import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const base = process.env.ZENTO_API_URL || 'http://localhost:5173/api';
async function request(path, method='GET', body, token, status=200) {
  const response = await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  const data = await response.json();
  assert.equal(response.status,status,method+' '+path+' '+JSON.stringify(data));
  return data;
}

const suffix = randomUUID();
const password = 'Test-password-'+suffix;
const owner = async index => (await request('/auth/register','POST',{company:'Smoke '+index+' '+suffix,email:index+'-'+suffix+'@test.invalid',password},undefined,201)).token;
await request('/health');
const a=await owner(1);
const b=await owner(2);
const create = (type, data, token=a, status=201) => request('/records/'+type,'POST',data,token,status);
const client=await create('clients',{name:'Smoke client'});
assert.deepEqual(await request('/records/clients','GET',undefined,b),[]);
await request('/records/clients/'+client.id,'PATCH',{name:'Isolated?'},b,404);
await create('bookings',{clientId:client.id},b,404);
const email='worker-'+suffix+'@test.invalid';
const worker=await request('/staff','POST',{name:'Smoke worker',email,password,role:'WORKER'},a,201);
const {token}=await request('/auth/login','POST',{email,password},undefined,201);
const bookingData={title:'Cleaning',clientId:client.id,assignedStaffId:worker.id,date:'2030-01-10',time:'09:00',duration:60};
const booking=await create('bookings',bookingData);
await create('bookings',{...bookingData,time:'09:30'},a,409);
const job=await request('/bookings/'+booking.id+'/job','POST',{},a,201);
assert.equal((await request('/bookings/'+booking.id+'/job','POST',{},a,201)).id,job.id);
assert.equal((await request('/records/jobs','GET',undefined,token))[0].id,job.id);
await request('/records/clients','GET',undefined,token,403);
await request('/records/jobs/'+job.id,'PATCH',{status:'Completed'},token,409);
await request('/records/jobs/'+job.id,'PATCH',{checklist:'Clean kitchen\nVacuum lobby'},a);
await request('/records/jobs/'+job.id,'PATCH',{status:'Arrived'},token);
await request('/records/jobs/'+job.id,'PATCH',{status:'In Progress'},token,409);
const photo = '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5/ooooA//2Q==';
await request('/jobs/'+job.id+'/evidence','POST',{phase:'before',jpeg:photo},token,201);
await request('/jobs/'+job.id+'/evidence','GET',undefined,b,404);
await request('/records/jobs/'+job.id,'PATCH',{status:'In Progress'},token);
await request('/records/jobs/'+job.id,'PATCH',{status:'Completed'},token,409);
await request('/jobs/'+job.id+'/evidence','POST',{phase:'after',jpeg:photo},token,201);
const evidence = await request('/jobs/'+job.id+'/evidence','GET',undefined,a);
assert.deepEqual(evidence.map(record=>record.data.phase),['before','after']);
assert.ok(evidence.every(record=>record.data.jobId===job.id && record.data.staffId===worker.id));
await request('/records/jobs/'+job.id,'PATCH',{status:'Completed'},token,409);
await request('/jobs/'+job.id+'/checklist','PATCH',{index:0,done:true},token);
await request('/jobs/'+job.id+'/checklist','PATCH',{index:1,done:true},token);
await request('/records/jobs/'+job.id,'PATCH',{status:'Completed'},token);
await request('/attendance/clock','POST',{action:'in'},token,201);
await request('/attendance/clock','POST',{action:'out'},token,201);
const invoice=await create('invoices',{number:'Smoke-001',clientId:client.id,amount:100});
await create('payments',{invoiceId:invoice.id,amount:101},a,409);
const payment=await create('payments',{invoiceId:invoice.id,amount:50});
let [current]=await request('/records/invoices','GET',undefined,a);
assert.equal(current.data.balance,50);
await request('/records/payments/'+payment.id,'DELETE',undefined,a);
[current]=await request('/records/invoices','GET',undefined,a);
assert.equal(current.data.balance,100);
assert.equal((await create('payroll',{staffId:worker.id,salary:100,overtime:10,deductions:5})).data.netPay,105);
assert.equal((await request('/summary','GET',undefined,a)).completedJobs,1);
console.log('Tenant isolation, scheduling, worker, attendance, invoices, payroll and reports passed');

const site = await create('sites',{name:'Site A',clientId:client.id,address:'1 Main Street',contact:'Reception',contactPhone:'+92 300 1234567',notes:'Use the side entrance',mapPin:'24.8607, 67.0011'});
const visitBooking = await create('bookings',{title:'Site cleaning',siteId:site.id,assignedStaffId:worker.id,date:'2030-01-11',time:'09:00'});
const visitJob = await request('/bookings/'+visitBooking.id+'/job','POST',{},a,201);
const workerJobs = await request('/records/jobs','GET',undefined,token);
const visit = workerJobs.find(row=>row.id===visitJob.id).visit;
assert.equal(visit.customer,'Smoke client');
assert.equal(visit.address,'1 Main Street');
assert.equal(visit.pin,'24.8607,67.0011');
assert.equal(visit.sitePhone,'+92 300 1234567');
assert.equal(visit.access,'Use the side entrance');
await request('/records/jobs/'+visitJob.id,'PATCH',{address:'2 Main Street'},a);
const relocated = (await request('/records/jobs','GET',undefined,token)).find(row=>row.id===visitJob.id).visit;
assert.equal(relocated.address,'2 Main Street');
assert.equal(relocated.pin,'');
assert.ok(!(await request('/records/jobs','GET',undefined,b)).some(row=>row.id===visitJob.id));
await create('sites',{name:'Invalid pin',mapPin:'92.1, 12'},a,400);
console.log('Worker customer contact and service location checks passed');
await create('sites',{name:'Site B',clientId:client.id},b,404);
await create('equipment',{name:'Floor scrubber',siteId:site.id},b,404);
await create('equipment',{name:'Floor scrubber',assetTag:'EQ-001',siteId:site.id,staffId:worker.id});
await create('contracts',{title:'Service agreement',siteId:site.id,startDate:'2030-01-02',endDate:'2030-01-01'},a,400);
await create('contracts',{title:'Service agreement',clientId:client.id,siteId:site.id,startDate:'2030-01-01',endDate:'2030-12-31'});
await create('inspections',{title:'Site audit',siteId:site.id,score:101},a,400);
const inspection = await create('inspections',{title:'Site audit',siteId:site.id,score:'95',status:'Passed'});
assert.equal(inspection.data.score,95);
await create('incidents',{title:'Spill',siteId:site.id,severity:'Medium',status:'Open'});
await request('/records/sites/'+site.id,'DELETE',undefined,a,409);
await request('/records/attendance','GET',undefined,token);
await request('/records/incidents','GET',undefined,token,403);
console.log('Service sites, equipment, contracts, inspections and incident checks passed');

async function newWorker(name) {
  const email = name+'-'+suffix+'@test.invalid';
  const user = await request('/staff','POST',{name,email,password,role:'WORKER'},a,201);
  return {id:user.id,token:(await request('/auth/login','POST',{email,password},undefined,201)).token};
}
const nearest = await newWorker('nearest');
const farther = await newWorker('farther');
const offlineWorker = await newWorker('offline');
const dispatchDate = new Date().toISOString().slice(0,10);
const roster = await create('shifts',{staffId:nearest.id,date:dispatchDate,startTime:'08:00',endTime:'19:00'});
assert.equal((await request('/records/shifts','GET',undefined,nearest.token))[0].id,roster.id);
assert.deepEqual(await request('/records/shifts','GET',undefined,farther.token),[]);
await request('/attendance/location','POST',{latitude:24.86,longitude:67,localDate:dispatchDate},offlineWorker.token,409);
for (const person of [nearest,farther]) await request('/attendance/clock','POST',{action:'in'},person.token,201);
assert.ok((await request('/records/attendance','GET',undefined,a)).some(row=>row.data.staffId===nearest.id&&row.data.status==='On shift'));
await request('/attendance/location','POST',{latitude:24.87,longitude:67.01,localDate:dispatchDate},farther.token,201);
await request('/attendance/location','POST',{latitude:24.8607,longitude:67.0011,localDate:dispatchDate},nearest.token,201);
const auto = await create('bookings',{title:'Nearby booking',siteId:site.id,date:dispatchDate,time:'11:00',duration:60});
assert.equal(auto.data.assignedStaffId,nearest.id);
const assignedJobs = person => request('/records/jobs','GET',undefined,person.token);
assert.ok((await assignedJobs(nearest)).some(row=>row.data.bookingId===auto.id));
assert.ok(!(await assignedJobs(farther)).some(row=>row.data.bookingId===auto.id));
await request('/records/bookings/'+auto.id,'PATCH',{assignedStaffId:offlineWorker.id},a);
assert.ok(!(await assignedJobs(nearest)).some(row=>row.data.bookingId===auto.id));
assert.ok((await assignedJobs(offlineWorker)).some(row=>row.data.bookingId===auto.id));
const manual = await create('bookings',{title:'Manual booking',assignedStaffId:offlineWorker.id,date:dispatchDate,time:'14:00'});
assert.ok((await assignedJobs(offlineWorker)).some(row=>row.data.bookingId===manual.id));
const queued = await create('bookings',{title:'No site pin',date:dispatchDate,time:'15:00'});
assert.ok(!queued.data.assignedStaffId);
console.log('Shift schedule, attendance visibility, nearest dispatch and manual reassignment passed');

await request('/records/sites/'+site.id,'PATCH',{radius:150},a);
const fieldJob = (await assignedJobs(offlineWorker)).find(row=>row.data.bookingId===auto.id);
await request('/records/jobs/'+fieldJob.id,'PATCH',{status:'Arrived',latitude:24.9,longitude:67,accuracy:10},offlineWorker.token,409);
const arrived = await request('/records/jobs/'+fieldJob.id,'PATCH',{status:'Arrived',latitude:24.8607,longitude:67.0011,accuracy:12},offlineWorker.token);
assert.equal(arrived.data.arrivalVerification,'Within geofence');

await create('shifts',{staffId:nearest.id,date:dispatchDate,startTime:'10:00',endTime:'11:00'},a,409);
const timeOff = await create('time-off',{staffId:farther.id,startDate:'2031-01-10',endDate:'2031-01-11'},nearest.token);
assert.equal(timeOff.data.staffId,nearest.id);
assert.equal(timeOff.data.status,'Pending');
await request('/records/time-off/'+timeOff.id,'PATCH',{status:'Approved'},a);
await create('shifts',{staffId:nearest.id,date:'2031-01-10',startTime:'08:00',endTime:'12:00'},a,409);
assert.ok((await request('/workforce/locations','GET',undefined,a)).some(row=>row.staffId===nearest.id));
await request('/workforce/locations','GET',undefined,nearest.token,403);
const shift = await request('/attendance/clock','POST',{action:'out'},nearest.token,201);
const correctedIn = new Date(Date.parse(shift.data.checkIn)-3600000).toISOString();
await request('/attendance/'+shift.id+'/review','PATCH',{checkIn:correctedIn},a,400);
await request('/attendance/'+shift.id+'/review','PATCH',{checkIn:correctedIn,reason:'Confirmed with supervisor'},a);
assert.equal((await request('/attendance/'+shift.id+'/audit','GET',undefined,a))[0].data.reason,'Confirmed with supervisor');
assert.ok(!(await request('/workforce/locations','GET',undefined,a)).some(row=>row.staffId===nearest.id));

const sender = await request('/me','GET',undefined,a);
await request('/workforce/messages','POST',{recipient:nearest.id,text:'Use the side entrance'},a,201);
await request('/workforce/messages','POST',{recipient:sender.user.id,text:'Understood'},nearest.token,201);
await request('/workforce/messages','POST',{recipient:'all',text:'Schedule notice'},a,201);
assert.equal((await request('/workforce/messages','GET',undefined,nearest.token)).length,3);
assert.equal((await request('/workforce/messages','GET',undefined,farther.token)).length,1);
assert.deepEqual(await request('/workforce/messages','GET',undefined,b),[]);

await request('/workforce/messages','POST',{recipient:'site:'+site.id,text:'Site-specific update'},a,201);
assert.ok((await request('/workforce/messages','GET',undefined,offlineWorker.token)).some(row=>row.data.recipient==='site:'+site.id));
assert.ok(!(await request('/workforce/messages','GET',undefined,farther.token)).some(row=>row.data.recipient==='site:'+site.id));
const template=await create('checklist-templates',{name:'Standard visit',checklist:'Wipe surfaces\nMop floors'});
assert.equal((await create('jobs',{title:'Template job',templateId:template.id})).data.checklist,'Wipe surfaces\nMop floors');
await create('jobs',{title:'Wrong tenant',templateId:template.id},b,404);
const training=await create('training',{title:'Site induction',staffId:nearest.id,link:'https://training.test.invalid'});
await request('/training/'+training.id+'/complete','PATCH',{},farther.token,404);
assert.equal((await request('/training/'+training.id+'/complete','PATCH',{},nearest.token)).data.status,'Completed');
const recurring = await create('bookings',{title:'Weekly office clean',clientId:client.id,date:'2031-02-01',time:'09:00',repeatWeeks:2});
const clientHistory=await request('/clients/'+client.id+'/history','GET',undefined,a);
assert.equal(clientHistory.filter(row=>row.title==='Weekly office clean').length,3);
assert.ok(clientHistory.some(row=>row.id===recurring.id));
await request('/clients/'+client.id+'/history','GET',undefined,b,404);
const schedule = await request('/clients/'+client.id+'/schedule-link','POST',{},a,201);
const publicRows = await request('/public/schedule/'+schedule.token);
assert.equal(publicRows.filter(row=>row.title==='Weekly office clean').length,3);
assert.ok(publicRows.every(row=>!('assignedStaffId' in row)));
await request('/clients/'+client.id+'/schedule-link','POST',{revoke:true},a,201);
await request('/public/schedule/'+schedule.token,'GET',undefined,undefined,404);
console.log('Job checklists, geofence, time-off rules, audited timesheets, messaging and recurring schedules passed');

if (process.env.ZENTO_TEST_ADMIN_EMAIL && process.env.ZENTO_TEST_ADMIN_PASSWORD) {
  const admin = (await request('/platform/login','POST',{email:process.env.ZENTO_TEST_ADMIN_EMAIL,password:process.env.ZENTO_TEST_ADMIN_PASSWORD},undefined,201)).token;
  await request('/platform/companies','GET',undefined,a,403);
  const {company} = await request('/me','GET',undefined,a);
  assert.ok((await request('/platform/companies','GET',undefined,admin)).some(row => row.id===company.id));
  await request('/platform/companies/'+company.id,'PATCH',{active:false},admin);
  await request('/records/clients','GET',undefined,a,401);
  await request('/platform/companies/'+company.id,'PATCH',{active:true},admin);
  await request('/records/clients','GET',undefined,a);
  console.log('Super Admin isolation and company suspension passed');
}

if (process.env.ZENTO_TEST_INBOUND_OWNER && process.env.ZENTO_INBOUND_TOKEN) {
  const {token:ownerToken} = await request('/auth/login','POST',{email:process.env.ZENTO_TEST_INBOUND_OWNER,password:process.env.ZENTO_TEST_INBOUND_PASSWORD},undefined,201);
  await create('service-rates',{name:'Deep clean',amount:5000,currency:'pkr'},ownerToken);
  const inbound={channel:'email',sender:'customer@test.invalid',messageId:suffix,text:'Service: Deep clean\nDate: 2030-08-15\nTime: 10:00\nAddress: 1 Main Street'};
  await request('/integrations/booking-message','POST',inbound,undefined,401);
  const first=await request('/integrations/booking-message','POST',inbound,process.env.ZENTO_INBOUND_TOKEN,201);
  assert.ok(first.bookingId && first.quoteId);
  assert.ok(['Provider not configured','Submitted'].includes(first.delivery));
  const replay=await request('/integrations/booking-message','POST',inbound,process.env.ZENTO_INBOUND_TOKEN,201);
  assert.equal(replay.id,first.id);
  assert.equal(replay.duplicate,true);
  const [quote]=await request('/records/quotes','GET',undefined,ownerToken);
  assert.equal(quote.data.amount,5000);
  const [booking]=await request('/records/bookings','GET',undefined,ownerToken);
  assert.equal(booking.data.status,'Requested');
  const incomplete=await request('/integrations/booking-message','POST',{...inbound,messageId:suffix+'-incomplete',text:'Please call me'},process.env.ZENTO_INBOUND_TOKEN,201);
  assert.equal(incomplete.quoteId,'');
  const {createHmac}=await import('node:crypto');
  if (process.env.WHATSAPP_APP_SECRET && process.env.WHATSAPP_PHONE_NUMBER_ID) {
    const payload=JSON.stringify({entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:process.env.WHATSAPP_PHONE_NUMBER_ID},messages:[{id:suffix+'-wa',from:'923001234567',type:'text',text:{body:inbound.text}}]}}]}]});
    const endpoint=base+'/integrations/whatsapp';
    const signed='sha256='+createHmac('sha256',process.env.WHATSAPP_APP_SECRET).update(payload).digest('hex');
    const post = signature => fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-Hub-Signature-256':signature},body:payload});
    assert.equal((await post('wrong')).status,401);
    assert.equal((await post(signed)).status,200);
    const inquiries=await request('/records/inquiries','GET',undefined,ownerToken);
    assert.ok(inquiries.some(row=>row.data.channel==='whatsapp' && row.data.quoteId));
  }
  if (process.env.RESEND_WEBHOOK_SECRET && process.env.RESEND_INBOUND_ADDRESS) {
    const eventId='msg_'+suffix;
    const timestamp=String(Math.floor(Date.now()/1000));
    const payload=JSON.stringify({type:'email.received',data:{email_id:randomUUID(),to:[process.env.RESEND_INBOUND_ADDRESS]}});
    const secret=Buffer.from(process.env.RESEND_WEBHOOK_SECRET.slice(6),'base64');
    const signed='v1,'+createHmac('sha256',secret).update(eventId+'.'+timestamp+'.'+payload).digest('base64');
    const post = signature => fetch(base+'/integrations/email',{method:'POST',headers:{'Content-Type':'application/json','svix-id':eventId,'svix-timestamp':timestamp,'svix-signature':signature},body:payload});
    assert.equal((await post('wrong')).status,401);
    const response=await post(signed);
    assert.equal(response.status,200);
    assert.ok((await response.json()).quoteId);
  }
  console.log('Booking intake, rate matching, replay protection and signed WhatsApp/email webhooks passed');
}

const username='zento-'+suffix.slice(0,20);
await request('/me/username','PATCH',{username},a);
const usernameLogin=await request('/auth/login','POST',{identifier:username.toUpperCase(),password},undefined,201);
assert.equal(usernameLogin.user.username,username);
await request('/me/username','PATCH',{username},b,409);
const withUsername=await request('/staff','POST',{name:'Username worker',email:'handle-'+suffix+'@test.invalid',username:'u-'+suffix.slice(0,20),password,role:'WORKER'},a,201);
assert.equal((await request('/auth/login','POST',{identifier:withUsername.username,password},undefined,201)).user.id,withUsername.id);
console.log('Email compatibility, username login and duplicate username checks passed');

if(process.env.ZENTO_TEST_RESET_MAIL_FILE && process.env.ZENTO_TEST_INBOUND_OWNER){
  const {readFile,unlink}=await import('node:fs/promises');
  const email=process.env.ZENTO_TEST_INBOUND_OWNER;
  const existing=process.env.ZENTO_TEST_INBOUND_PASSWORD;
  const login=await request('/auth/login','POST',{email,password:existing},undefined,201);
  const missing=await request('/auth/forgot-password','POST',{email:'absent@test.invalid'},undefined,201);
  const requested=await request('/auth/forgot-password','POST',{email},undefined,201);
  assert.deepEqual(missing,requested);
  const mail=await readFile(process.env.ZENTO_TEST_RESET_MAIL_FILE,'utf8');
  await unlink(process.env.ZENTO_TEST_RESET_MAIL_FILE);
  await request('/auth/forgot-password','POST',{email},undefined,201);
  await assert.rejects(readFile(process.env.ZENTO_TEST_RESET_MAIL_FILE),{code:'ENOENT'});
  const token=mail.match(/reset-password#([A-Za-z0-9_-]{43})/)?.[1];
  assert.ok(token);
  const next='reset-test-'+randomUUID();
  const attempts=await Promise.all([1,2].map(()=>fetch(base+'/auth/reset-password',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,password:next}),
  })));
  assert.deepEqual(attempts.map(response=>response.status).sort(),[201,400]);
  await request('/auth/login','POST',{email,password:existing},undefined,401);
  await request('/me','GET',undefined,login.token,401);
  await request('/auth/login','POST',{email,password:next},undefined,201);
  console.log('Password recovery tests passed');
}