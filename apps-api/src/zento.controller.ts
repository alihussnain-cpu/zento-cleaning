import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Headers,
  Req,
  Query,
  HttpCode,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHmac,
} from 'node:crypto';
import { Prisma } from '@prisma/client';
import { cents, payrollNet, overlaps } from './operations.js';
import { readBookingMessage, sendBookingReply } from './booking-messages.js';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
const db = new PrismaClient();
const TYPES = [
  'clients',
  'bookings',
  'jobs',
  'quotes',
  'service-rates',
  'inquiries',
  'invoices',
  'payments',
  'shifts',
  'attendance',
  'payroll',
  'inventory',
  'expenses',
  'sites',
  'contracts',
  'inspections',
  'equipment',
  'incidents',
  'checklist-templates',
  'availability',
  'time-off',
  'training',
  'staff-documents',
  'reports',
];
function fail(message: string, status = 400): never {
  throw new HttpException({ message }, status);
}
const normalizedUsername = (value: unknown) => {
  if (value === undefined || value === null || value === '') return null;
  const username = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(username))
    fail(
      'Username must have 3–32 letters, numbers, dots, underscores or hyphens',
    );
  return username;
};
function accountConflict(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  )
    fail('Email or username is already in use', 409);
  throw error;
}
const hash = (pass: string, salt = randomBytes(16).toString('hex')) =>
  `${salt}:${scryptSync(pass, salt, 64).toString('hex')}`;
const check = (pass: string, stored: string) => {
  const [salt, expected] = stored.split(':');
  if (!salt || !expected) return false;
  const actual = scryptSync(pass, salt, 64);
  const known = Buffer.from(expected, 'hex');
  return actual.length === known.length && timingSafeEqual(actual, known);
};
const secret = () => {
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32)
    fail('AUTH_SECRET must be configured', 500);
  return process.env.AUTH_SECRET!;
};
const sessionLifetime = 12 * 3600 * 1000;
const sign = (payload: object) => {
  const raw = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + sessionLifetime }),
  ).toString('base64url');
  return `${raw}.${createHmac('sha256', secret()).update(raw).digest('base64url')}`;
};
const readToken = (
  auth?: string,
): { uid: string; companyId: string; exp: number } => {
  const token = auth?.replace(/^Bearer /i, '') || '';
  const [raw, sig] = token.split('.');
  if (!raw || !sig) fail('Unauthorized', 401);
  const actual = createHmac('sha256', secret()).update(raw).digest('base64url');
  const a = Buffer.from(actual),
    b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b))
    fail('Unauthorized', 401);
  try {
    const v = JSON.parse(Buffer.from(raw, 'base64url').toString());
    if (!Number.isFinite(v.exp) || v.exp < Date.now())
      fail('Session expired', 401);
    return v;
  } catch {
    return fail('Unauthorized', 401);
  }
};
const clean = (data: any) => {
  if (!data || typeof data !== 'object' || Array.isArray(data))
    fail('Invalid record');
  const out: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(data)) {
    if (k.length > 60 || !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(k)) continue;
    if (typeof v === 'string') out[k] = v.slice(0, 3000);
    else if (
      (typeof v === 'number' && Number.isFinite(v)) ||
      typeof v === 'boolean' ||
      v === null
    )
      out[k] = v as any;
  }
  return out;
};
@Controller()
export class ZentoController {
  async user(auth?: string) {
    const claims = readToken(auth);
    const user = await db.user.findFirst({
      where: {
        id: claims.uid,
        companyId: claims.companyId,
        active: true,
        company: { active: true },
      },
    });
    if (
      !user ||
      (user.passwordChangedAt &&
        claims.exp - sessionLifetime < user.passwordChangedAt.getTime())
    )
      fail('Unauthorized', 401);
    return user!;
  }
  @Get('health') health() {
    return { ok: true, service: 'Zento API' };
  }
  @Post('auth/register') async register(@Body() b: any) {
    const name = String(b?.company || '').trim(),
      email = String(b?.email || '')
        .trim()
        .toLowerCase(),
      password = String(b?.password || '');
    if (
      name.length < 2 ||
      !/^\S+@\S+\.\S+$/.test(email) ||
      password.length < 10
    )
      fail(
        'Company, valid email and password of at least 10 characters required',
      );
    if (await db.user.findUnique({ where: { email } }))
      fail('Email already registered', 409);
    const username = normalizedUsername(b?.username);
    const company = await db.company
      .create({
        data: {
          name,
          users: {
            create: {
              name: String(b.name || 'Owner').slice(0, 100),
              email,
              username,
              passwordHash: hash(password),
              role: 'OWNER',
            },
          },
        },
        include: { users: { select: { id: true, name: true, role: true } } },
      })
      .catch(accountConflict);
    const [user] = company.users;
    return {
      token: sign({ uid: user.id, companyId: company.id }),
      user: { id: user.id, name: user.name, email, username, role: user.role },
      company,
    };
  }
  @Post('auth/forgot-password')
  async forgotPassword(@Body() body: any) {
    const email =
      typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
      fail('Enter a valid email address');
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM;
    const configuredUrl =
      process.env.ZENTO_PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '';
    let link: URL;
    try {
      link = new URL('/reset-password', configuredUrl);
      if (
        !apiKey ||
        !from ||
        link.protocol !== 'https:' ||
        link.username ||
        link.password
      )
        throw Error();
    } catch {
      return fail(
        'Password reset email is not configured. Contact your Zento administrator.',
        503,
      );
    }
    const user = await db.user.findFirst({
      where: { email, active: true, company: { active: true } },
      select: { id: true, companyId: true },
    });
    if (!user) return { ok: true };
    const token = randomBytes(32).toString('base64url');
    const digest = createHmac('sha256', secret())
      .update('password-reset:' + token)
      .digest('hex');
    const issued = await this.transaction(user.companyId, async (tx) => {
      const where = {
        companyId: user.companyId,
        type: 'password-reset',
        data: { path: ['userId'], equals: user.id },
      };
      const existing = await tx.record.findFirst({ where });
      const previous = existing?.data as { requestedAt?: number } | undefined;
      const now = Date.now();
      if (previous?.requestedAt && now - previous.requestedAt < 60_000)
        return false;
      const data = {
        userId: user.id,
        digest,
        requestedAt: now,
        expiresAt: now + 30 * 60_000,
      };
      if (existing)
        await tx.record.update({ where: { id: existing.id }, data: { data } });
      else
        await tx.record.create({
          data: { companyId: user.companyId, type: 'password-reset', data },
        });
      return true;
    });
    if (!issued) return { ok: true };
    link.hash = token;
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(6000),
        headers: {
          Authorization: 'Bearer ' + apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [email],
          subject: 'Reset your Zento password',
          text:
            'Open this link to reset your Zento password: ' +
            link.href +
            '\n\nIt expires after 30 minutes and can be used once. If you did not request it, ignore this message.',
        }),
      });
      if (!response.ok)
        console.warn(
          'Zento password reset email provider returned HTTP ' +
            response.status,
        );
    } catch {
      console.warn('Zento password reset email provider could not be reached');
    }
    return { ok: true };
  }

  @Post('auth/reset-password')
  async resetPassword(@Body() body: any) {
    const { token, password } = body || {};
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token))
      fail('This reset link is invalid or expired', 400);
    if (
      typeof password !== 'string' ||
      password.length < 10 ||
      password.length > 128
    )
      fail('Use a password with 10–128 characters');
    const digest = createHmac('sha256', secret())
      .update('password-reset:' + token)
      .digest('hex');
    const where = {
      type: 'password-reset',
      data: { path: ['digest'], equals: digest },
    };
    const reset =
      (await db.record.findFirst({
        where,
        select: { id: true, companyId: true },
      })) ?? fail('This reset link is invalid or expired', 400);
    return this.transaction(reset.companyId, async (tx) => {
      const row = await tx.record.findFirst({
        where: { ...where, id: reset.id, companyId: reset.companyId },
      });
      const data = row?.data as
        { userId: string; expiresAt: number } | undefined;
      if (!row || !data || data.expiresAt <= Date.now())
        fail('This reset link is invalid or expired', 400);
      const result = await tx.user.updateMany({
        where: {
          id: data.userId,
          companyId: reset.companyId,
          active: true,
          company: { active: true },
        },
        data: { passwordHash: hash(password), passwordChangedAt: new Date() },
      });
      if (!result.count) fail('This reset link is invalid or expired', 400);
      await tx.record.delete({ where: { id: row.id } });
      return { ok: true };
    });
  }

  @Post('auth/login') async login(@Body() b: any) {
    const identity = String(b?.identifier || b?.email || '')
      .trim()
      .toLowerCase();
    const suppliedPassword = b?.password;
    if (
      typeof suppliedPassword !== 'string' ||
      suppliedPassword.length > 1024 ||
      identity.length > 254
    )
      fail('Invalid credentials', 401);
    const user =
      (await db.user.findUnique({
        where: identity.includes('@')
          ? { email: identity }
          : { username: identity },
        include: { company: true },
      })) ?? fail('Invalid credentials', 401);
    if (
      !user ||
      !user.active ||
      !user.company.active ||
      !check(String(b?.password || ''), user.passwordHash)
    )
      fail('Invalid credentials', 401);
    const company = await db.company.findUnique({
      where: { id: user.companyId },
    });
    return {
      token: sign({ uid: user.id, companyId: user.companyId }),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
        role: user.role,
      },
      company,
    };
  }
  @Get('me') async me(@Headers('authorization') auth?: string) {
    const u = await this.user(auth);
    const company = await db.company.findUnique({ where: { id: u.companyId } });
    return {
      user: {
        id: u.id,
        name: u.name,
        email: u.email,
        username: u.username,
        role: u.role,
      },
      company,
    };
  }
  @Patch('me/username')
  async setUsername(@Headers('authorization') auth: string, @Body() body: any) {
    const user = await this.user(auth);
    const username = normalizedUsername(body?.username);
    if (!username) fail('Enter a username');
    return db.user
      .update({
        where: { id: user.id },
        data: { username },
        select: { username: true },
      })
      .catch(accountConflict);
  }

  @Get('staff') async staff(@Headers('authorization') auth?: string) {
    const u = await this.user(auth);
    if (u.role === 'WORKER')
      return [
        {
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          active: u.active,
        },
      ];
    return db.user.findMany({
      where: { companyId: u.companyId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }
  @Post('staff') async createStaff(
    @Headers('authorization') auth: string,
    @Body() b: any,
  ) {
    const u = await this.user(auth);
    if (!['OWNER', 'ADMIN', 'MANAGER'].includes(u.role)) fail('Forbidden', 403);
    const email = String(b.email || '')
        .toLowerCase()
        .trim(),
      password = String(b.password || '');
    if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 10)
      fail('Valid email and password (10+ characters) required');
    if (await db.user.findUnique({ where: { email } }))
      fail('Email already in use', 409);
    const role = (u.role === 'MANAGER'
      ? ['WORKER']
      : ['ADMIN', 'MANAGER', 'WORKER']
    ).includes(b.role)
      ? b.role
      : 'WORKER';
    const username = normalizedUsername(b?.username);
    const staff = await db.user
      .create({
        data: {
          companyId: u.companyId,
          email,
          username,
          name: String(b.name || 'Worker').slice(0, 100),
          role,
          passwordHash: hash(password),
        },
      })
      .catch(accountConflict);
    return { id: staff.id, name: staff.name, email, username, role };
  }
  @Patch('staff/:id') async staffUpdate(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() b: any,
  ) {
    const u = await this.user(auth);
    if (!['OWNER', 'ADMIN'].includes(u.role)) fail('Forbidden', 403);
    const target = await db.user.findFirst({
      where: { id, companyId: u.companyId },
    });
    if (!target || target.role === 'OWNER') fail('Not found or protected', 404);
    return db.user.update({
      where: { id },
      data: {
        active: typeof b.active === 'boolean' ? b.active : target.active,
        name: typeof b.name === 'string' ? b.name.slice(0, 100) : target.name,
      },
      select: { id: true, name: true, email: true, role: true, active: true },
    });
  }
  @Get('records/:type') async list(
    @Headers('authorization') auth: string,
    @Param('type') type: string,
  ) {
    const u = await this.user(auth);
    if (!TYPES.includes(type)) fail('Unknown module', 404);
    const where: any = { companyId: u.companyId, type };
    if (u.role === 'WORKER') {
      if (
        ![
          'jobs',
          'bookings',
          'shifts',
          'attendance',
          'availability',
          'time-off',
          'training',
          'staff-documents',
        ].includes(type)
      )
        fail('Forbidden', 403);
      if (type === 'jobs' || type === 'bookings')
        where.data = { path: ['assignedStaffId'], equals: u.id };
      else where.data = { path: ['staffId'], equals: u.id };
    }
    const records = await db.record.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    if (type === 'attendance')
      return records.map((row) => {
        const { latitude, longitude, locationAt, localDate, ...data } =
          row.data as Record<string, any>;
        const minutes = Math.max(
          0,
          Math.round(
            (Date.parse(data.checkOut) - Date.parse(data.checkIn)) / 60000,
          ),
        );
        return {
          ...row,
          data: {
            ...data,
            minutes: Number.isFinite(minutes) ? minutes : '',
            review: data.review || 'Pending',
          },
        };
      });
    if (type !== 'jobs') return records;

    const links = new Set<string>();
    for (const row of records) {
      const data = row.data as Record<string, unknown>;
      for (const key of ['clientId', 'siteId']) {
        if (typeof data[key] === 'string' && data[key]) links.add(data[key]);
      }
    }
    const linked = links.size
      ? await db.record.findMany({
          where: {
            companyId: u.companyId,
            id: { in: [...links] },
            type: { in: ['clients', 'sites'] },
          },
        })
      : [];
    const byId = new Map(linked.map((row) => [row.id, row]));
    const siteClientIds = linked.flatMap((row) => {
      const data = row.data as Record<string, unknown>;
      return row.type === 'sites' &&
        typeof data.clientId === 'string' &&
        data.clientId &&
        !byId.has(data.clientId)
        ? [data.clientId]
        : [];
    });
    if (siteClientIds.length) {
      const clients = await db.record.findMany({
        where: {
          companyId: u.companyId,
          type: 'clients',
          id: { in: siteClientIds },
        },
      });
      for (const client of clients) byId.set(client.id, client);
    }

    const field = (data: Record<string, unknown>, key: string) =>
      typeof data[key] === 'string' ? data[key].trim() : '';

    return records.map((row) => {
      const data = row.data as Record<string, unknown>;
      const siteRow = byId.get(field(data, 'siteId'));
      const site =
        siteRow?.type === 'sites'
          ? (siteRow.data as Record<string, unknown>)
          : {};
      const clientId = field(data, 'clientId');
      const siteClientId = field(site, 'clientId');
      const validSite =
        !clientId || !siteClientId || siteClientId === clientId ? site : {};
      const clientRow = byId.get(clientId || siteClientId);
      const client =
        clientRow?.type === 'clients'
          ? (clientRow.data as Record<string, unknown>)
          : {};
      const jobAddress = field(data, 'address');
      const siteAddress = field(validSite, 'address');
      // Use the site pin only when a different job-specific address was not supplied.
      const pin =
        !jobAddress || jobAddress === siteAddress
          ? field(validSite, 'mapPin')
          : '';
      return {
        ...row,
        visit: {
          customer: field(client, 'name') || field(data, 'client'),
          customerPhone: field(client, 'phone'),
          customerEmail: field(client, 'email'),
          site: field(validSite, 'name'),
          siteContact: field(validSite, 'contact'),
          sitePhone: field(validSite, 'contactPhone'),
          access: field(validSite, 'notes'),
          address: jobAddress || siteAddress || field(client, 'address'),
          pin,
          arrivalRadius: pin
            ? Number(field(validSite, 'radius') || validSite.radius || 0)
            : 0,
        },
      };
    });
  }

  @Post('platform/login')
  platformLogin(@Body() body: any) {
    const {
      SUPER_ADMIN_EMAIL: email,
      SUPER_ADMIN_PASSWORD_HASH: passwordHash,
    } = process.env;
    if (
      !email ||
      !passwordHash ||
      String(body?.email).trim().toLowerCase() !== email.toLowerCase() ||
      !check(String(body?.password ?? ''), passwordHash)
    )
      fail('Invalid credentials', 401);
    const user = {
      id: 'platform',
      name: 'Super Admin',
      email,
      role: 'SUPER_ADMIN',
    };
    return {
      user,
      company: { id: 'platform', name: 'Platform' },
      token: sign({ uid: 'platform', companyId: 'platform' }),
    };
  }

  private platform(auth: string) {
    const token = readToken(auth);
    if (
      token.uid !== 'platform' ||
      token.companyId !== 'platform' ||
      !process.env.SUPER_ADMIN_PASSWORD_HASH
    )
      fail('Forbidden', 403);
  }

  @Get('platform/companies')
  companies(@Headers('authorization') auth: string) {
    this.platform(auth);
    return db.company.findMany({
      include: { _count: { select: { users: true, records: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Patch('platform/companies/:id')
  async companyStatus(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    this.platform(auth);
    if (typeof body?.active !== 'boolean') fail('Active must be true or false');
    const result = await db.company.updateMany({
      where: { id },
      data: { active: body.active },
    });
    if (!result.count) fail('Company not found', 404);
    return { ok: true };
  }

  private transaction<T>(
    companyId: string,
    run: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    return db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Company" WHERE id = ${companyId} FOR UPDATE`;
      return run(tx);
    });
  }

  private async validate(
    tx: Prisma.TransactionClient,
    companyId: string,
    type: string,
    data: any,
    id?: string,
  ) {
    if (type === 'service-rates') {
      const amount = Number(data.amount);
      if (
        !String(data.name || '').trim() ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        typeof data.currency !== 'string' ||
        !/^[A-Z]{3}$/.test(data.currency.trim().toUpperCase())
      )
        fail('Enter a service name, positive rate and 3-letter currency code');
      data.currency = data.currency.trim().toUpperCase();
      data.amount = amount;
    }
    if (
      type === 'checklist-templates' &&
      (!String(data.name || '').trim() || !this.jobTasks(data).length)
    )
      fail('Enter a checklist name and at least one task');
    if (
      ['jobs', 'bookings'].includes(type) &&
      data.templateId &&
      !this.jobTasks(data).length
    ) {
      const template =
        (await tx.record.findFirst({
          where: {
            id: data.templateId,
            companyId,
            type: 'checklist-templates',
          },
        })) ?? fail('Checklist template not found', 404);
      data.checklist = (template.data as any).checklist;
    }
    if (type === 'time-off' || type === 'availability') {
      if (
        !data.staffId ||
        !/^\d{4}-\d{2}-\d{2}$/.test(data.startDate) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(data.endDate) ||
        data.endDate < data.startDate
      )
        fail('Select an employee and valid start and end dates');
    }
    if (
      type === 'shifts' &&
      data.staffId &&
      data.date &&
      data.startTime &&
      data.endTime
    ) {
      const [shifts, absences] = await Promise.all([
        tx.record.findMany({
          where: {
            companyId,
            type: 'shifts',
            data: { path: ['staffId'], equals: data.staffId },
          },
        }),
        tx.record.findMany({
          where: {
            companyId,
            type: 'time-off',
            data: { path: ['staffId'], equals: data.staffId },
          },
        }),
      ]);
      if (
        shifts.some((row) => {
          const shift = row.data as any;
          return (
            row.id !== id &&
            shift.date === data.date &&
            data.startTime < shift.endTime &&
            shift.startTime < data.endTime
          );
        })
      )
        fail('This worker already has an overlapping shift', 409);
      if (
        absences.some((row) => {
          const absence = row.data as any;
          return (
            absence.status === 'Approved' &&
            absence.startDate <= data.date &&
            absence.endDate >= data.date
          );
        })
      )
        fail('This worker has approved time off on that date', 409);
    }
    if (
      type === 'sites' &&
      data.radius &&
      (!Number.isFinite(Number(data.radius)) ||
        Number(data.radius) < 30 ||
        Number(data.radius) > 2000)
    )
      fail('Arrival radius must be 30–2000 meters');
    if (type === 'shifts') {
      const time = /^([01]\d|2[0-3]):[0-5]\d$/;
      if (
        !data.staffId ||
        !/^\d{4}-\d{2}-\d{2}$/.test(data.date) ||
        !time.test(data.startTime) ||
        !time.test(data.endTime) ||
        data.startTime >= data.endTime
      )
        fail('Select an employee, date and an end time after the start time');
    }
    if (type === 'inspections' && data.score != null && data.score !== '') {
      const score = Number(data.score);
      if (!Number.isFinite(score) || score < 0 || score > 100)
        fail('Inspection score must be between 0 and 100');
      data.score = score;
    }
    if (
      type === 'contracts' &&
      data.startDate &&
      data.endDate &&
      data.endDate < data.startDate
    )
      fail('Contract end date must follow the start date');
    for (const [key, target] of [
      ['clientId', 'clients'],
      ['siteId', 'sites'],
      ['bookingId', 'bookings'],
      ['invoiceId', 'invoices'],
    ]) {
      if (
        data[key] &&
        !(await tx.record.findFirst({
          where: { id: data[key], companyId, type: target },
        }))
      )
        fail('Linked record not found', 404);
    }
    if (
      data.clientId &&
      data.siteId &&
      ['jobs', 'bookings', 'contracts'].includes(type)
    ) {
      const site = await tx.record.findFirst({
        where: { id: data.siteId, companyId, type: 'sites' },
      });
      const siteClientId = (site?.data as Record<string, unknown> | undefined)
        ?.clientId;
      if (siteClientId && siteClientId !== data.clientId)
        fail('Select a service site that belongs to the chosen client');
    }
    if (type === 'sites' && data.mapPin) {
      const pin = String(data.mapPin).trim();
      const [latitude, longitude] = pin.split(',').map(Number);
      if (
        !/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(pin) ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180
      )
        fail('Map pin must be latitude, longitude in decimal degrees');
      data.mapPin = latitude + ',' + longitude;
    }

    for (const key of ['staffId', 'assignedStaffId']) {
      if (
        data[key] &&
        !(await tx.user.findFirst({ where: { id: data[key], companyId } }))
      )
        fail('Employee not found', 404);
    }

    try {
      if (type === 'payroll')
        data.netPay = payrollNet(data.salary, data.overtime, data.deductions);
      if (type === 'invoices' || type === 'payments')
        data.amount = cents(data.amount) / 100;
    } catch (error) {
      fail((error as Error).message);
    }

    if (
      type === 'inventory' &&
      (!String(data.quantity ?? '').trim() ||
        !Number.isFinite(Number(data.quantity)) ||
        Number(data.quantity) < 0)
    ) {
      fail('Quantity must be nonnegative');
    }
    if (
      type === 'bookings' &&
      data.assignedStaffId &&
      data.status !== 'Cancelled'
    ) {
      const duration = Number(data.duration || 60);
      if (
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(data.time) ||
        !data.date ||
        !Number.isInteger(duration) ||
        duration < 1 ||
        Number(data.time.slice(0, 2)) * 60 +
          Number(data.time.slice(3)) +
          duration >
          1440
      )
        fail('Provide a date and a schedule ending by midnight');
      const bookings = await tx.record.findMany({
        where: { companyId, type, ...(id ? { id: { not: id } } : {}) },
      });
      if (
        bookings.some((row) => {
          const other = row.data as any;
          return (
            other.status !== 'Cancelled' &&
            other.date === data.date &&
            other.assignedStaffId === data.assignedStaffId &&
            typeof other.time === 'string' &&
            overlaps(
              { time: data.time, duration },
              { time: other.time, duration: Number(other.duration || 60) },
            )
          );
        })
      )
        fail('Employee already has an overlapping booking', 409);
    }
    if (type === 'payments' && data.invoiceId && data.amount <= 0)
      fail('Payment must be positive');
    if (type === 'invoices' && data.amount <= 0)
      fail('Invoice amount must be positive');
  }

  private async refreshInvoice(
    tx: Prisma.TransactionClient,
    companyId: string,
    id: string,
  ) {
    const invoice = await tx.record.findFirstOrThrow({
      where: { id, companyId, type: 'invoices' },
    });
    const data = invoice.data as Record<string, any>;
    const payments = await tx.record.findMany({
      where: {
        companyId,
        type: 'payments',
        data: { path: ['invoiceId'], equals: id },
      },
    });
    const paid = payments.reduce(
      (sum, payment) => sum + cents((payment.data as any).amount),
      0,
    );
    const total = cents(data.amount);
    if (paid > total) fail('Payments exceed the invoice amount', 409);
    await tx.record.update({
      where: { id },
      data: {
        data: {
          ...data,
          paid: paid / 100,
          balance: (total - paid) / 100,
          status: paid === total ? 'Paid' : paid ? 'Part paid' : 'Unpaid',
        },
      },
    });
  }

  @Post('records/:type')
  async create(
    @Headers('authorization') auth: string,
    @Param('type') type: string,
    @Body() body: any,
  ) {
    const user = await this.user(auth);
    if (!TYPES.includes(type)) fail('Unknown module', 404);
    if (user.role === 'WORKER' && !['availability', 'time-off'].includes(type))
      fail('Forbidden', 403);
    const data = clean(body);
    if (user.role === 'WORKER') {
      data.staffId = user.id;
      data.status = type === 'time-off' ? 'Pending' : 'Preferred';
    }
    return this.transaction(user.companyId, async (tx) => {
      await this.validate(tx, user.companyId, type, data);
      const row = await tx.record.create({
        data: { companyId: user.companyId, type, data },
      });
      if (
        type === 'payments' &&
        typeof data.invoiceId === 'string' &&
        data.invoiceId
      )
        await this.refreshInvoice(tx, user.companyId, data.invoiceId);
      if (type === 'bookings') {
        const repeats = Number(data.repeatWeeks || 0);
        if (!Number.isInteger(repeats) || repeats < 0 || repeats > 12)
          fail('Choose up to 12 additional weekly visits');
        if (repeats) {
          const first = new Date(String(data.date) + 'T00:00:00Z');
          if (
            !Number.isFinite(first.valueOf()) ||
            first.toISOString().slice(0, 10) !== data.date
          )
            fail('Choose a valid first booking date');
          for (let week = 1; week <= repeats; week++) {
            const date = new Date(first.getTime() + week * 7 * 86400000)
              .toISOString()
              .slice(0, 10);
            const recurring = {
              ...data,
              date,
              repeatWeeks: 0,
              seriesId: row.id,
            };
            await this.validate(tx, user.companyId, 'bookings', recurring);
            const visit = await tx.record.create({
              data: {
                companyId: user.companyId,
                type: 'bookings',
                data: recurring,
              },
            });
            await this.dispatchBookings(tx, user.companyId, visit.id);
          }
        }
        await this.dispatchBookings(tx, user.companyId, row.id);
        return tx.record.findUniqueOrThrow({ where: { id: row.id } });
      }
      if (type === 'invoices') {
        await this.refreshInvoice(tx, user.companyId, row.id);
        return tx.record.findUniqueOrThrow({ where: { id: row.id } });
      }
      return row;
    });
  }

  @Patch('records/:type/:id')
  async update(
    @Headers('authorization') auth: string,
    @Param('type') type: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const user = await this.user(auth);
    if (!TYPES.includes(type)) fail('Unknown module', 404);
    return this.transaction(user.companyId, async (tx) => {
      const row =
        (await tx.record.findFirst({
          where: { id, companyId: user.companyId, type },
        })) ?? fail('Not found', 404);
      const previous = row.data as Record<string, any>;
      const data = { ...previous, ...clean(body) };
      if (user.role === 'WORKER') {
        if (type !== 'jobs' || previous.assignedStaffId !== user.id)
          fail('Forbidden', 403);
        const status = body?.status;
        if (
          status === previous.status &&
          ['In Progress', 'Completed'].includes(status)
        )
          return row;
        const arrive =
          status === 'Arrived' &&
          !['Arrived', 'In Progress', 'Completed', 'Cancelled'].includes(
            previous.status,
          );
        const start =
          status === 'In Progress' &&
          previous.status === 'Arrived' &&
          previous.beforePhoto === true;
        const finish =
          status === 'Completed' &&
          previous.status === 'In Progress' &&
          previous.afterPhoto === true;
        if (status === previous.status && status === 'Arrived') return row;
        const tasks = this.jobTasks(previous);
        const checked = Array.isArray(previous.checkedTasks)
          ? previous.checkedTasks
          : [];
        if (finish && tasks.some((task, index) => !checked.includes(index)))
          fail('Complete the job checklist first', 409);
        let arrival: Record<string, string | number> = {};
        if (arrive && previous.siteId) {
          const site = await tx.record.findFirst({
            where: {
              id: previous.siteId,
              companyId: user.companyId,
              type: 'sites',
            },
          });
          const siteData = site?.data as Record<string, any> | undefined;
          const radius = Number(siteData?.radius);
          if (
            radius > 0 &&
            siteData?.mapPin &&
            (!previous.address || previous.address === siteData.address)
          ) {
            const { latitude, longitude, accuracy } = body;
            if (
              ![latitude, longitude, accuracy].every(Number.isFinite) ||
              Math.abs(latitude) > 90 ||
              Math.abs(longitude) > 180 ||
              accuracy < 0 ||
              accuracy > radius
            )
              fail(
                'Enable precise location to verify arrival at this site',
                409,
              );
            const [lat, lon] = siteData.mapPin.split(',').map(Number);
            const distance =
              this.distanceKm(latitude, longitude, lat, lon) * 1000;
            if (!Number.isFinite(distance) || distance > radius)
              fail('You are outside the arrival area for this site', 409);
            arrival = {
              arrivalDistanceM: Math.round(distance),
              arrivalAccuracyM: Math.round(accuracy),
              arrivalVerification: 'Within geofence',
            };
          }
        }
        if (!arrive && !start && !finish)
          fail(
            'Mark arrival and upload the required photo before changing status',
            409,
          );
        return tx.record.update({
          where: { id },
          data: {
            data: {
              ...previous,
              status,
              ...(arrive
                ? {
                    ...arrival,
                    arrivedAt: new Date().toISOString(),
                    fieldWorker: user.name,
                    fieldWorkerId: user.id,
                  }
                : start
                  ? { checkIn: new Date().toISOString() }
                  : { checkOut: new Date().toISOString() }),
            },
          },
        });
      }
      if (
        type === 'attendance' &&
        (previous.review === 'Approved' ||
          data.checkIn !== previous.checkIn ||
          data.checkOut !== previous.checkOut)
      )
        fail('Use timesheet review to change recorded hours', 409);
      if (
        type === 'bookings' &&
        data.assignedStaffId !== previous.assignedStaffId
      ) {
        const linked = await tx.record.findFirst({
          where: {
            companyId: user.companyId,
            type: 'jobs',
            data: { path: ['bookingId'], equals: id },
          },
        });
        const status = (linked?.data as Record<string, any> | undefined)
          ?.status;
        if (status && !['Pending', 'Cancelled'].includes(status))
          fail('This job has already started', 409);
      }
      if (
        type === 'jobs' &&
        data.checklist !== previous.checklist &&
        ['In Progress', 'Completed'].includes(previous.status)
      )
        fail('Checklist is locked after cleaning starts', 409);
      await this.validate(tx, user.companyId, type, data, id);
      await tx.record.update({ where: { id }, data: { data } });
      if (type === 'bookings')
        await this.dispatchBookings(tx, user.companyId, id);
      const invoiceIds =
        type === 'invoices'
          ? [id]
          : type === 'payments'
            ? [previous.invoiceId, data.invoiceId]
            : [];
      for (const invoiceId of new Set(invoiceIds.filter(Boolean)))
        await this.refreshInvoice(tx, user.companyId, invoiceId);
      return tx.record.findUniqueOrThrow({ where: { id } });
    });
  }

  @Delete('records/:type/:id')
  async remove(
    @Headers('authorization') auth: string,
    @Param('type') type: string,
    @Param('id') id: string,
  ) {
    const user = await this.user(auth);
    if (user.role === 'WORKER') fail('Forbidden', 403);
    if (!TYPES.includes(type)) fail('Unknown module', 404);
    return this.transaction(user.companyId, async (tx) => {
      const row =
        (await tx.record.findFirst({
          where: { id, companyId: user.companyId, type },
        })) ?? fail('Not found', 404);
      const link = (
        {
          clients: 'clientId',
          sites: 'siteId',
          invoices: 'invoiceId',
          bookings: 'bookingId',
        } as Record<string, string>
      )[type];
      if (
        link &&
        (await tx.record.findFirst({
          where: {
            companyId: user.companyId,
            data: { path: [link], equals: id },
          },
        }))
      )
        fail('Remove linked records first', 409);
      if (type === 'attendance' && (row.data as any).review === 'Approved')
        fail('Approved timesheets cannot be deleted', 409);
      if (type === 'jobs')
        await tx.record.deleteMany({
          where: {
            companyId: user.companyId,
            type: 'job-photo',
            data: { path: ['jobId'], equals: id },
          },
        });
      await tx.record.delete({ where: { id } });
      const invoiceId = (row.data as any).invoiceId;
      if (type === 'payments' && invoiceId)
        await this.refreshInvoice(tx, user.companyId, invoiceId);
      return { ok: true };
    });
  }

  private async dispatchBookings(
    tx: Prisma.TransactionClient,
    companyId: string,
    bookingId?: string,
  ) {
    const bookings = await tx.record.findMany({
      where: {
        companyId,
        type: 'bookings',
        ...(bookingId ? { id: bookingId } : {}),
      },
      orderBy: { createdAt: 'asc' },
    });
    const [shifts, workers, sites, jobs, absences] = await Promise.all([
      tx.record.findMany({
        where: { companyId, type: 'attendance' },
        orderBy: { createdAt: 'desc' },
      }),
      tx.user.findMany({
        where: { companyId, active: true, role: 'WORKER' },
        select: { id: true },
      }),
      tx.record.findMany({ where: { companyId, type: 'sites' } }),
      tx.record.findMany({ where: { companyId, type: 'jobs' } }),
      tx.record.findMany({
        where: {
          companyId,
          type: 'time-off',
          data: { path: ['status'], equals: 'Approved' },
        },
      }),
    ]);
    const workerIds = new Set(workers.map((worker) => worker.id));
    const positions = new Map<
      string,
      { latitude: number; longitude: number }
    >();
    for (const shift of shifts) {
      const data = shift.data as any;
      if (
        !data.checkIn ||
        data.checkOut ||
        !workerIds.has(data.staffId) ||
        positions.has(data.staffId)
      )
        continue;
      if (
        data.locationAt &&
        Date.now() - Date.parse(data.locationAt) <= 5 * 60_000 &&
        typeof data.latitude === 'number' &&
        typeof data.longitude === 'number'
      )
        positions.set(data.staffId, data);
    }
    const bySite = new Map(sites.map((site) => [site.id, site.data as any]));
    const byBooking = new Map(
      jobs.map((job) => [(job.data as any).bookingId, job]),
    );
    const distance = (
      origin: { latitude: number; longitude: number },
      latitude: number,
      longitude: number,
    ) => {
      const radians = Math.PI / 180;
      const a =
        Math.sin(((latitude - origin.latitude) * radians) / 2) ** 2 +
        Math.cos(origin.latitude * radians) *
          Math.cos(latitude * radians) *
          Math.sin(((longitude - origin.longitude) * radians) / 2) ** 2;
      return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
    };
    for (const booking of bookings) {
      const data = booking.data as Record<string, any>;
      const existing = byBooking.get(booking.id);
      const existingData = existing?.data as Record<string, any> | undefined;
      if (
        existingData &&
        !['Pending', 'Cancelled'].includes(existingData.status)
      )
        continue;
      if (data.status === 'Cancelled') {
        if (existing && existingData?.status !== 'Cancelled') {
          await tx.record.update({
            where: { id: existing.id },
            data: { data: { ...existingData, status: 'Cancelled' } },
          });
        }
        continue;
      }
      if (existing && !bookingId && data.assignedStaffId) continue;
      if (data.status === 'Requested' && !data.assignedStaffId) continue;
      let workerId = data.assignedStaffId;
      if (!workerId && existing && existingData?.assignedStaffId) {
        await tx.record.update({
          where: { id: existing.id },
          data: { data: { ...existingData, assignedStaffId: '' } },
        });
      }
      if (!workerId) {
        const site = bySite.get(data.siteId);
        if (
          !site?.mapPin ||
          (data.address && data.address !== site.address) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(data.date) ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(data.time)
        )
          continue;
        const [latitude, longitude] = site.mapPin.split(',').map(Number);
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
        const duration = Number(data.duration || 60);
        const start =
          Number(data.time.slice(0, 2)) * 60 + Number(data.time.slice(3));
        if (
          !Number.isInteger(duration) ||
          duration < 1 ||
          start + duration > 1440
        )
          continue;
        // Only dispatch same-day bookings using the worker's local calendar date.
        const eligible = [...positions]
          .filter(([id, position]) => {
            if ((position as any).localDate !== data.date) return false;
            if (
              absences.some((row) => {
                const absence = row.data as any;
                return (
                  absence.staffId === id &&
                  absence.startDate <= data.date &&
                  absence.endDate >= data.date
                );
              })
            )
              return false;
            return !jobs.some((job) => {
              const assigned = job.data as any;
              if (
                job.id === existing?.id ||
                assigned.assignedStaffId !== id ||
                ['Completed', 'Cancelled'].includes(assigned.status)
              )
                return false;
              return (
                assigned.status === 'In Progress' ||
                (assigned.date === data.date &&
                  (!assigned.time ||
                    overlaps(
                      { time: data.time, duration },
                      {
                        time: assigned.time,
                        duration: Number(assigned.duration || 60),
                      },
                    )))
              );
            });
          })
          .map(([id, position]) => ({
            id,
            km: distance(position, latitude, longitude),
          }))
          .filter((candidate) => candidate.km <= 15)
          .sort((a, b) => a.km - b.km || a.id.localeCompare(b.id));

        const candidate = eligible[0];
        if (!candidate) continue;
        workerId = candidate.id;
        data.assignedStaffId = workerId;
        await tx.record.update({ where: { id: booking.id }, data: { data } });
      }
      const jobData = {
        ...existingData,
        ...data,
        assignedStaffId: workerId,
        bookingId: booking.id,
        status: 'Pending',
      };
      const job = existing
        ? await tx.record.update({
            where: { id: existing.id },
            data: { data: jobData },
          })
        : await tx.record.create({
            data: { companyId, type: 'jobs', data: jobData },
          });
      byBooking.set(booking.id, job);
      const existingIndex = jobs.findIndex((row) => row.id === job.id);
      if (existingIndex >= 0) jobs[existingIndex] = job;
      else jobs.push(job);
    }
  }

  @Post('attendance/location')
  async workerLocation(
    @Headers('authorization') auth: string,
    @Body() body: any,
  ) {
    const user = await this.user(auth);
    if (user.role !== 'WORKER') fail('Forbidden', 403);
    const { latitude, longitude, localDate } = body || {};
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180 ||
      typeof localDate !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(localDate)
    )
      fail('Invalid worker location');
    return this.transaction(user.companyId, async (tx) => {
      const rows = await tx.record.findMany({
        where: {
          companyId: user.companyId,
          type: 'attendance',
          data: { path: ['staffId'], equals: user.id },
        },
        orderBy: { createdAt: 'desc' },
      });
      const shift =
        rows.find(
          (row) => (row.data as any).checkIn && !(row.data as any).checkOut,
        ) ?? fail('Start a shift first', 409);
      await tx.record.update({
        where: { id: shift.id },
        data: {
          data: {
            ...(shift.data as object),
            latitude,
            longitude,
            localDate,
            locationAt: new Date().toISOString(),
          },
        },
      });
      await this.dispatchBookings(tx, user.companyId);
      return { ok: true };
    });
  }

  private jobTasks(data: Record<string, any>): string[] {
    return typeof data.checklist === 'string'
      ? data.checklist
          .split(/\r?\n/)
          .map((line: string) => line.trim())
          .filter(Boolean)
          .slice(0, 30)
      : [];
  }
  private distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
    const r = Math.PI / 180;
    const a =
      Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
      Math.cos(lat1 * r) *
        Math.cos(lat2 * r) *
        Math.sin(((lon2 - lon1) * r) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
  }

  @Patch('jobs/:id/checklist')
  async toggleTask(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const user = await this.user(auth);
    return this.transaction(user.companyId, async (tx) => {
      const row =
        (await tx.record.findFirst({
          where: { id, companyId: user.companyId, type: 'jobs' },
        })) ?? fail('Job not found', 404);
      const data = row.data as Record<string, any>;
      if (user.role !== 'WORKER' || data.assignedStaffId !== user.id)
        fail('Forbidden', 403);
      if (data.status !== 'In Progress')
        fail('Start cleaning before recording tasks', 409);
      const { index, done } = body || {};
      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index >= this.jobTasks(data).length ||
        typeof done !== 'boolean'
      )
        fail('Invalid task');
      const checked = new Set<number>(
        Array.isArray(data.checkedTasks) ? data.checkedTasks : [],
      );
      if (done) checked.add(index);
      else checked.delete(index);
      return tx.record.update({
        where: { id },
        data: { data: { ...data, checkedTasks: [...checked] } },
      });
    });
  }

  @Get('clients/:id/history')
  async clientHistory(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
  ) {
    const user = await this.user(auth);
    if (user.role === 'WORKER') fail('Forbidden', 403);
    if (
      !(await db.record.findFirst({
        where: { id, companyId: user.companyId, type: 'clients' },
      }))
    )
      fail('Client not found', 404);
    const rows = await db.record.findMany({
      where: {
        companyId: user.companyId,
        type: { in: ['sites', 'bookings', 'jobs', 'quotes', 'invoices'] },
        data: { path: ['clientId'], equals: id },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map((row) => {
      const data = row.data as any;
      return {
        id: row.id,
        type: row.type,
        title: data.title || data.name || data.number,
        date: data.date || data.dueDate,
        status: data.status,
        amount: data.amount,
      };
    });
  }

  @Post('clients/:id/schedule-link')
  async shareSchedule(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const user = await this.user(auth);
    if (user.role === 'WORKER') fail('Forbidden', 403);
    return this.transaction(user.companyId, async (tx) => {
      const client =
        (await tx.record.findFirst({
          where: { id, companyId: user.companyId, type: 'clients' },
        })) ?? fail('Client not found', 404);
      const token =
        body?.revoke === true ? '' : randomBytes(32).toString('base64url');
      const digest = token
        ? createHmac('sha256', secret()).update(token).digest('hex')
        : '';
      await tx.record.update({
        where: { id },
        data: {
          data: {
            ...(client.data as object),
            scheduleHash: digest,
            scheduleExpiresAt: token ? Date.now() + 7 * 86400000 : 0,
          },
        },
      });
      return { token };
    });
  }

  @Get('public/schedule/:token')
  async publicSchedule(@Param('token') token: string) {
    if (!/^[\w-]{43}$/.test(token)) fail('Schedule link unavailable', 404);
    const hash = createHmac('sha256', secret()).update(token).digest('hex');
    const client = await db.record.findFirst({
      where: {
        type: 'clients',
        company: { active: true },
        data: { path: ['scheduleHash'], equals: hash },
      },
    });
    if (!client || !((client.data as any).scheduleExpiresAt > Date.now()))
      fail('Schedule link unavailable', 404);
    const rows = await db.record.findMany({
      where: {
        companyId: client.companyId,
        type: 'bookings',
        data: { path: ['clientId'], equals: client.id },
      },
      take: 200,
      orderBy: { createdAt: 'desc' },
    });
    const today = new Date().toISOString().slice(0, 10);
    return rows
      .map((row) => row.data as any)
      .filter(
        (data) =>
          data.date >= today &&
          !['Cancelled', 'Requested'].includes(data.status),
      )
      .sort((a, b) =>
        (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')),
      )
      .map((data) => ({
        title: data.title,
        date: data.date,
        time: data.time || '',
        status: data.status || 'Scheduled',
      }));
  }

  @Patch('training/:id/complete')
  async completeTraining(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
  ) {
    const user = await this.user(auth);
    const row =
      (await db.record.findFirst({
        where: {
          id,
          companyId: user.companyId,
          type: 'training',
          data: { path: ['staffId'], equals: user.id },
        },
      })) ?? fail('Training not found', 404);
    const data = row.data as Record<string, any>;
    if (data.completedAt) return row;
    return db.record.update({
      where: { id },
      data: {
        data: {
          ...data,
          status: 'Completed',
          completedAt: new Date().toISOString(),
        },
      },
    });
  }

  private async teamSites(companyId: string, userId: string, office: boolean) {
    const assignments = office
      ? []
      : await db.record.findMany({
          where: {
            companyId,
            type: 'jobs',
            data: { path: ['assignedStaffId'], equals: userId },
          },
        });
    const siteIds = assignments
      .map((row) => String((row.data as any).siteId || ''))
      .filter(Boolean);
    if (!office && !siteIds.length) return [];
    const sites = await db.record.findMany({
      where: {
        companyId,
        type: 'sites',
        ...(office ? {} : { id: { in: siteIds } }),
      },
    });
    return sites.map((row) => ({
      id: 'site:' + row.id,
      name: 'Site team: ' + String((row.data as any).name),
    }));
  }

  @Get('workforce/messages')
  async messages(@Headers('authorization') auth: string) {
    const user = await this.user(auth);
    const sites = await this.teamSites(
      user.companyId,
      user.id,
      user.role !== 'WORKER',
    );
    return db.record.findMany({
      where: {
        companyId: user.companyId,
        type: 'team-message',
        OR: [
          { data: { path: ['recipient'], equals: 'all' } },
          { data: { path: ['recipient'], equals: user.id } },
          { data: { path: ['senderId'], equals: user.id } },
          ...sites.map((site) => ({
            data: { path: ['recipient'], equals: site.id },
          })),
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  @Post('workforce/messages')
  async sendMessage(@Headers('authorization') auth: string, @Body() body: any) {
    const user = await this.user(auth);
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    const recipient = typeof body?.recipient === 'string' ? body.recipient : '';
    if (!text || text.length > 1500 || !recipient)
      fail('Select a recipient and enter a message');
    let recipientName = '';
    if (recipient === 'all') {
      if (user.role === 'WORKER')
        fail('Only office staff can post announcements', 403);
      recipientName = 'Company announcement';
    } else if (recipient.startsWith('site:')) {
      const sites = await this.teamSites(
        user.companyId,
        user.id,
        user.role !== 'WORKER',
      );
      const site =
        sites.find((item) => item.id === recipient) ??
        fail('Site team not found', 404);
      recipientName = site.name;
    } else {
      const target =
        (await db.user.findFirst({
          where: { id: recipient, companyId: user.companyId, active: true },
        })) ?? fail('Recipient not found', 404);
      if (user.role === 'WORKER' && target.role === 'WORKER')
        fail('Workers can message office staff or site teams', 403);
      recipientName = target.name;
    }
    return db.record.create({
      data: {
        companyId: user.companyId,
        type: 'team-message',
        data: {
          recipient,
          recipientName,
          text,
          senderId: user.id,
          sender: user.name,
        },
      },
    });
  }

  @Get('workforce/office')
  async messageDirectory(@Headers('authorization') auth: string) {
    const user = await this.user(auth);
    const [people, sites] = await Promise.all([
      db.user.findMany({
        where: {
          companyId: user.companyId,
          active: true,
          id: { not: user.id },
          ...(user.role === 'WORKER' ? { role: { not: 'WORKER' } } : {}),
        },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.teamSites(user.companyId, user.id, user.role !== 'WORKER'),
    ]);
    return [...people, ...sites];
  }

  @Get('attendance/:id/audit')
  async timeAudit(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
  ) {
    const user = await this.user(auth);
    if (user.role === 'WORKER') fail('Forbidden', 403);
    return db.record.findMany({
      where: {
        companyId: user.companyId,
        type: 'time-audit',
        data: { path: ['attendanceId'], equals: id },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Get('workforce/locations')
  async liveLocations(@Headers('authorization') auth: string) {
    const user = await this.user(auth);
    if (user.role === 'WORKER') fail('Forbidden', 403);
    const [people, attendance] = await Promise.all([
      db.user.findMany({
        where: { companyId: user.companyId, active: true, role: 'WORKER' },
        select: { id: true, name: true },
      }),
      db.record.findMany({
        where: { companyId: user.companyId, type: 'attendance' },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const names = new Map(people.map((person) => [person.id, person.name]));
    return attendance.flatMap((row) => {
      const data = row.data as any;
      if (
        !names.has(data.staffId) ||
        !data.checkIn ||
        data.checkOut ||
        !Number.isFinite(data.latitude) ||
        !Number.isFinite(data.longitude) ||
        !(Date.now() - Date.parse(data.locationAt) < 5 * 60_000)
      )
        return [];
      return [
        {
          staffId: data.staffId,
          name: names.get(data.staffId),
          latitude: data.latitude,
          longitude: data.longitude,
          updatedAt: data.locationAt,
        },
      ];
    });
  }

  @Patch('attendance/:id/review')
  async reviewAttendance(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const user = await this.user(auth);
    if (user.role === 'WORKER') fail('Forbidden', 403);
    return this.transaction(user.companyId, async (tx) => {
      const row =
        (await tx.record.findFirst({
          where: { id, companyId: user.companyId, type: 'attendance' },
        })) ?? fail('Timesheet not found', 404);
      const before = row.data as Record<string, any>;
      if (!before.checkIn || !before.checkOut)
        fail('Close the shift before approval', 409);
      const checkIn = body?.checkIn ?? before.checkIn;
      const checkOut = body?.checkOut ?? before.checkOut;
      if (
        ![checkIn, checkOut].every(
          (value) =>
            typeof value === 'string' && Number.isFinite(Date.parse(value)),
        ) ||
        Date.parse(checkOut) <= Date.parse(checkIn) ||
        Date.parse(checkOut) > Date.now()
      )
        fail('Enter valid timestamps');
      const reason = String(body?.reason || '')
        .trim()
        .slice(0, 300);
      if (
        (checkIn !== before.checkIn || checkOut !== before.checkOut) &&
        !reason
      )
        fail('Enter a reason for changing recorded hours');
      if (
        before.review === 'Approved' &&
        checkIn === before.checkIn &&
        checkOut === before.checkOut
      )
        return { ok: true };
      const data = {
        ...before,
        checkIn: new Date(checkIn).toISOString(),
        checkOut: new Date(checkOut).toISOString(),
        review: 'Approved',
        reviewedBy: user.name,
      };
      await tx.record.update({ where: { id }, data: { data } });
      await tx.record.create({
        data: {
          companyId: user.companyId,
          type: 'time-audit',
          data: {
            attendanceId: id,
            staffId: before.staffId,
            previousIn: before.checkIn,
            previousOut: before.checkOut,
            checkIn: data.checkIn,
            checkOut: data.checkOut,
            reviewer: user.name,
            reason,
          },
        },
      });
      return { ok: true };
    });
  }

  @Get('jobs/:id/evidence')
  async evidence(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
  ) {
    const user = await this.user(auth);
    const job =
      (await db.record.findFirst({
        where: { id, companyId: user.companyId, type: 'jobs' },
      })) ?? fail('Job not found', 404);
    if (user.role === 'WORKER' && (job.data as any).assignedStaffId !== user.id)
      fail('Job not found', 404);
    return db.record.findMany({
      where: {
        companyId: user.companyId,
        type: 'job-photo',
        data: { path: ['jobId'], equals: id },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  @Post('jobs/:id/evidence')
  async uploadEvidence(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const user = await this.user(auth);
    const phase = body?.phase;
    const jpeg = body?.jpeg;
    if (phase !== 'before' && phase !== 'after') fail('Choose before or after');
    if (
      typeof jpeg !== 'string' ||
      jpeg.length > 750_000 ||
      !/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(jpeg)
    )
      fail('Upload a JPEG photo under 550 KB');
    const bytes = Buffer.from(jpeg, 'base64');
    if (
      bytes.length < 10 ||
      bytes[bytes.length - 2] !== 0xff ||
      bytes[bytes.length - 1] !== 0xd9
    )
      fail('Invalid JPEG photo');
    return this.transaction(user.companyId, async (tx) => {
      const job =
        (await tx.record.findFirst({
          where: { id, companyId: user.companyId, type: 'jobs' },
        })) ?? fail('Job not found', 404);
      const data = job.data as Record<string, any>;
      if (user.role !== 'WORKER' || data.assignedStaffId !== user.id)
        fail('Forbidden', 403);
      if (data.status !== (phase === 'before' ? 'Arrived' : 'In Progress'))
        fail('Update job status before uploading this photo', 409);
      const existing = await tx.record.findFirst({
        where: {
          companyId: user.companyId,
          type: 'job-photo',
          AND: [
            { data: { path: ['jobId'], equals: id } },
            { data: { path: ['phase'], equals: phase } },
          ],
        },
      });
      const photo = {
        jobId: id,
        phase,
        staffId: user.id,
        staffName: user.name,
        jpeg,
        capturedAt: new Date().toISOString(),
      };
      if (existing)
        await tx.record.update({
          where: { id: existing.id },
          data: { data: photo },
        });
      else
        await tx.record.create({
          data: { companyId: user.companyId, type: 'job-photo', data: photo },
        });
      await tx.record.update({
        where: { id },
        data: {
          data: {
            ...data,
            [phase === 'before' ? 'beforePhoto' : 'afterPhoto']: true,
          },
        },
      });
      return { ok: true };
    });
  }

  @Post('attendance/clock')
  async clock(@Headers('authorization') auth: string, @Body() body: any) {
    const user = await this.user(auth);
    if (body?.action !== 'in' && body?.action !== 'out')
      fail('Choose clock in or clock out');
    return this.transaction(user.companyId, async (tx) => {
      const rows = await tx.record.findMany({
        where: {
          companyId: user.companyId,
          type: 'attendance',
          data: { path: ['staffId'], equals: user.id },
        },
        orderBy: { createdAt: 'desc' },
      });
      const open = rows.find(
        (row) => (row.data as any).checkIn && !(row.data as any).checkOut,
      );
      const now = new Date().toISOString();
      if (body.action === 'in') {
        if (open) return open;
        return tx.record.create({
          data: {
            companyId: user.companyId,
            type: 'attendance',
            data: {
              staffId: user.id,
              date: now.slice(0, 10),
              checkIn: now,
              status: 'On shift',
            },
          },
        });
      }
      const shift = open ?? fail('No open shift', 409);
      return tx.record.update({
        where: { id: shift.id },
        data: {
          data: {
            ...(shift.data as object),
            checkOut: now,
            status: 'Shift ended',
            latitude: null,
            longitude: null,
            locationAt: null,
          },
        },
      });
    });
  }

  @Post('bookings/:id/job')
  async bookingJob(
    @Headers('authorization') auth: string,
    @Param('id') id: string,
  ) {
    const user = await this.user(auth);
    if (user.role === 'WORKER') fail('Forbidden', 403);
    return this.transaction(user.companyId, async (tx) => {
      const booking =
        (await tx.record.findFirst({
          where: { id, companyId: user.companyId, type: 'bookings' },
        })) ?? fail('Booking not found', 404);
      const data = booking.data as Record<string, any>;
      if (data.status === 'Cancelled') fail('Booking is cancelled', 409);
      const existing = await tx.record.findFirst({
        where: {
          companyId: user.companyId,
          type: 'jobs',
          data: { path: ['bookingId'], equals: id },
        },
      });
      if (existing) return existing;
      return tx.record.create({
        data: {
          companyId: user.companyId,
          type: 'jobs',
          data: { ...data, bookingId: id, status: 'Pending' },
        },
      });
    });
  }

  @Get('integrations/whatsapp')
  verifyWhatsApp(@Query() query: Record<string, string>) {
    const token = process.env.WHATSAPP_VERIFY_TOKEN;
    if (
      !token ||
      query['hub.mode'] !== 'subscribe' ||
      query['hub.verify_token'] !== token ||
      !/^\d+$/.test(query['hub.challenge'])
    )
      fail('Forbidden', 403);
    return query['hub.challenge'];
  }

  @HttpCode(200)
  @Post('integrations/whatsapp')
  async receiveWhatsApp(
    @Req() req: RawBodyRequest<Request>,
    @Body() body: any,
  ) {
    const secret = process.env.WHATSAPP_APP_SECRET;
    const numberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const ingress = process.env.ZENTO_INBOUND_TOKEN;
    if (!secret || !numberId || !ingress || !req.rawBody)
      return fail('Webhook not configured', 503);
    const signature = Buffer.from(
      String(req.headers['x-hub-signature-256'] || ''),
    );
    const expected = Buffer.from(
      'sha256=' +
        createHmac('sha256', secret).update(req.rawBody).digest('hex'),
    );
    if (
      signature.length !== expected.length ||
      !timingSafeEqual(signature, expected)
    )
      fail('Invalid signature', 401);
    for (const entry of body?.entry || []) {
      for (const change of entry.changes || []) {
        if (
          change.field !== 'messages' ||
          change.value?.metadata?.phone_number_id !== numberId
        )
          continue;
        for (const message of change.value.messages || []) {
          if (message.type !== 'text' || !message.text?.body) continue;
          await this.incomingBooking('Bearer ' + ingress, {
            channel: 'whatsapp',
            sender: message.from,
            messageId: message.id,
            text: message.text.body,
          });
        }
      }
    }
    return { ok: true };
  }

  @HttpCode(200)
  @Post('integrations/email')
  async receiveEmail(@Req() req: RawBodyRequest<Request>, @Body() event: any) {
    const secret = process.env.RESEND_WEBHOOK_SECRET;
    const apiKey = process.env.RESEND_API_KEY;
    const destination = process.env.RESEND_INBOUND_ADDRESS?.toLowerCase();
    const ingress = process.env.ZENTO_INBOUND_TOKEN;
    if (
      !secret?.startsWith('whsec_') ||
      !apiKey ||
      !destination ||
      !ingress ||
      !req.rawBody
    )
      return fail('Webhook not configured', 503);
    const id = String(req.headers['svix-id'] || '');
    const timestamp = String(req.headers['svix-timestamp'] || '');
    const signatures = String(req.headers['svix-signature'] || '').split(' ');
    const expected = Buffer.from(
      createHmac('sha256', Buffer.from(secret.slice(6), 'base64'))
        .update(id + '.' + timestamp + '.')
        .update(req.rawBody)
        .digest('base64'),
    );
    if (
      !id ||
      !/^\d+$/.test(timestamp) ||
      Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 ||
      !signatures.some((signature) => {
        if (!signature.startsWith('v1,')) return false;
        const candidate = Buffer.from(signature.slice(3));
        return (
          candidate.length === expected.length &&
          timingSafeEqual(candidate, expected)
        );
      })
    )
      fail('Invalid signature', 401);
    const emailId = event?.data?.email_id;
    const recipients = event?.data?.to;
    if (
      event?.type !== 'email.received' ||
      !Array.isArray(recipients) ||
      !recipients.some((value) => String(value).toLowerCase() === destination)
    )
      return { ok: true };
    if (typeof emailId !== 'string' || !/^[a-f0-9-]{36}$/i.test(emailId))
      fail('Invalid inbound email ID');
    const response = await fetch(
      'https://api.resend.com/emails/receiving/' + emailId,
      {
        headers: { Authorization: 'Bearer ' + apiKey },
        signal: AbortSignal.timeout(10000),
      },
    );
    if (!response.ok) fail('Cannot retrieve the inbound email', 502);
    const email = await response.json();
    const headers = new Map(
      Object.entries(email.headers || {}).map(([key, value]) => [
        key.toLowerCase(),
        String(value).toLowerCase(),
      ]),
    );
    const address = String(email.from || event.data.from || '');
    const sender = (/<([^<>]+)>/.exec(address)?.[1] || address).trim();
    if (
      sender.toLowerCase() === destination ||
      (headers.get('auto-submitted') &&
        headers.get('auto-submitted') !== 'no') ||
      /^(bulk|list|junk)$/.test(headers.get('precedence') || '') ||
      !email.text?.trim()
    )
      return { ok: true };
    return this.incomingBooking('Bearer ' + ingress, {
      channel: 'email',
      sender,
      messageId: emailId,
      text: email.text.slice(0, 6000),
    });
  }

  @Post('integrations/booking-message')
  async incomingBooking(
    @Headers('authorization') auth: string,
    @Body() body: any,
  ) {
    const { ZENTO_INBOUND_TOKEN: secret, ZENTO_INBOUND_COMPANY_ID: companyId } =
      process.env;
    const provided = Buffer.from(auth || '');
    const expected = Buffer.from('Bearer ' + (secret || ''));
    if (
      !secret ||
      secret.length < 32 ||
      !companyId ||
      provided.length !== expected.length ||
      !timingSafeEqual(provided, expected)
    )
      fail('Unauthorized', 401);
    const tenantId = companyId ?? fail('Unauthorized', 401);
    const company =
      (await db.company.findFirst({ where: { id: tenantId, active: true } })) ??
      fail('Company unavailable', 404);
    const channel = body?.channel;
    if (channel !== 'email' && channel !== 'whatsapp')
      fail('Unsupported channel');
    const sender = String(body?.sender || '')
      .trim()
      .toLowerCase();
    if (
      channel === 'email'
        ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sender)
        : !/^\+?[1-9]\d{7,14}$/.test(sender)
    )
      fail('Invalid sender');
    const messageId = String(body?.messageId || '').trim();
    const text = String(body?.text || '').trim();
    if (
      !messageId ||
      messageId.length > 250 ||
      !text ||
      text.length > 6000 ||
      sender.length > 250
    )
      fail('Invalid message');
    const externalId = channel + ':' + messageId;
    const booking = readBookingMessage(text);
    const result = await this.transaction(tenantId, async (tx) => {
      const duplicate = await tx.record.findFirst({
        where: {
          companyId: tenantId,
          type: 'inquiries',
          data: { path: ['externalId'], equals: externalId },
        },
      });
      if (duplicate) return { inquiry: duplicate, duplicate: true };
      const rates = await tx.record.findMany({
        where: { companyId: tenantId, type: 'service-rates' },
      });
      const matched = rates
        .map((row) => row.data as any)
        .filter(
          (rate) =>
            rate.active !== 'No' &&
            String(rate.name).trim().toLowerCase() ===
              booking.service.toLowerCase(),
        );
      const rate = matched.length === 1 ? matched[0] : undefined;
      let bookingId = '';
      let quoteId = '';
      let reply =
        'Thanks for contacting ' +
        company.name +
        '. We received your message. For an automatic estimate, please reply with the following fields on separate lines: Service:, Date: YYYY-MM-DD, Time: HH:MM, Address:, and optionally Name:.';
      if (booking.complete && rate) {
        const contactKey = channel === 'email' ? 'email' : 'phone';
        const known = await tx.record.findFirst({
          where: {
            companyId: tenantId,
            type: 'clients',
            data: { path: [contactKey], equals: sender },
          },
        });
        const client =
          known ||
          (await tx.record.create({
            data: {
              companyId: tenantId,
              type: 'clients',
              data: {
                name: booking.name || sender,
                [contactKey]: sender,
                address: booking.address,
              },
            },
          }));
        const clientName = String((client.data as any).name || sender);
        const saved = await tx.record.create({
          data: {
            companyId: tenantId,
            type: 'bookings',
            data: {
              title: booking.service,
              client: clientName,
              clientId: client.id,
              date: booking.date,
              time: booking.time,
              address: booking.address,
              status: 'Requested',
              channel,
            },
          },
        });
        bookingId = saved.id;
        const quote = await tx.record.create({
          data: {
            companyId: tenantId,
            type: 'quotes',
            data: {
              title: booking.service,
              client: clientName,
              clientId: client.id,
              bookingId,
              amount: rate.amount,
              currency: rate.currency,
              status: 'Estimated',
            },
          },
        });
        quoteId = quote.id;
        reply = `Hi ${clientName}, your cleaning estimate is ${rate.currency} ${Number(rate.amount).toFixed(2)} for ${booking.service} at ${booking.address}. Requested visit: ${booking.date} at ${booking.time}. Quote reference: ${quote.id}. Our office will confirm availability.`;
      } else if (booking.complete) {
        reply =
          'Thanks for contacting ' +
          company.name +
          '. We received your cleaning request. Our office will review your service and send an estimate.';
      }
      const inquiry = await tx.record.create({
        data: {
          companyId: tenantId,
          type: 'inquiries',
          data: {
            title: booking.service || 'Cleaning inquiry',
            externalId,
            channel,
            sender,
            text,
            bookingId,
            quoteId,
            reply,
            status: quoteId ? 'Estimated' : 'Office review',
            delivery: 'Sending',
          },
        },
      });
      return { inquiry, duplicate: false };
    });
    if (result.duplicate)
      return {
        id: result.inquiry.id,
        duplicate: true,
        delivery: (result.inquiry.data as any).delivery,
      };
    const data = result.inquiry.data as Record<string, any>;
    const delivery = await sendBookingReply(
      channel,
      sender,
      data.reply,
      result.inquiry.id,
    );
    await db.record.updateMany({
      where: { id: result.inquiry.id, companyId: tenantId, type: 'inquiries' },
      data: { data: { ...data, delivery } },
    });
    return {
      id: result.inquiry.id,
      bookingId: data.bookingId,
      quoteId: data.quoteId,
      delivery,
    };
  }

  @Get('summary')
  async summary(@Headers('authorization') auth: string) {
    const user = await this.user(auth);
    if (user.role === 'WORKER') fail('Forbidden', 403);
    const rows = await db.record.findMany({
      where: {
        companyId: user.companyId,
        type: {
          in: [
            'jobs',
            'invoices',
            'payments',
            'expenses',
            'inventory',
            'payroll',
            'attendance',
            'staff-documents',
          ],
        },
      },
    });
    const byType = (type: string) =>
      rows.filter((row) => row.type === type).map((row) => row.data as any);
    const total = (type: string, key: string) =>
      byType(type).reduce((sum, row) => sum + (Number(row[key]) || 0), 0);
    return {
      checklistJobs: byType('jobs').filter((job) => this.jobTasks(job).length)
        .length,
      approvedHours:
        Math.round(
          byType('attendance')
            .filter((shift) => shift.review === 'Approved')
            .reduce(
              (sum, shift) =>
                sum +
                (Date.parse(shift.checkOut) - Date.parse(shift.checkIn)) /
                  3600000,
              0,
            ) * 100,
        ) / 100,
      expiringDocuments: byType('staff-documents').filter(
        (doc) =>
          doc.endDate &&
          doc.endDate <=
            new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      ).length,
      jobs: byType('jobs').length,
      completedJobs: byType('jobs').filter((job) => job.status === 'Completed')
        .length,
      payments: total('payments', 'amount'),
      invoiceBalance: byType('invoices').reduce(
        (sum, row) =>
          sum +
          Number(row.balance ?? (row.status === 'Paid' ? 0 : row.amount || 0)),
        0,
      ),
      expenses: total('expenses', 'amount'),
      netPayroll: total('payroll', 'netPay'),
      lowStock: byType('inventory').filter(
        (item) => Number(item.quantity) <= Number(item.reorderLevel || 0),
      ).length,
    };
  }
}
