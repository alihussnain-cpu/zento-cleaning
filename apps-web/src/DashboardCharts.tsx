import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { ClipboardList } from "lucide-react";
const pieColors = ["#2563eb", "#16a34a", "#f59e0b", "#8b5cf6"];
export default function DashboardCharts({
  dataPoints,
  jobs,
}: {
  dataPoints: { day: string; jobs: number }[];
  jobs: { data: { status?: string } }[];
}) {
  return (
    <>
      <section className="panel chart-panel">
        <h3>Jobs Overview</h3>
        <p>Weekly activity overview</p>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={dataPoints}>
            <defs>
              <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563eb" stopOpacity={0.22} />
                <stop offset="100%" stopColor="#2563eb" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#eef1f6" vertical={false} />
            <XAxis dataKey="day" />
            <YAxis />
            <Tooltip />
            <Area
              type="monotone"
              dataKey="jobs"
              stroke="#2563eb"
              fill="url(#fill)"
              strokeWidth={3}
            />
          </AreaChart>
        </ResponsiveContainer>
      </section>
      <section className="panel chart-panel">
        <h3>Jobs by Status</h3>
        {jobs.length === 0 ? (
          <div className="chart-empty">
            <ClipboardList size={28} />
            <strong>No jobs to chart</strong>
            <span>
              Job status will appear here once you add your first job.
            </span>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={210}>
            <PieChart>
              <Pie
                data={[
                  "Pending",
                  "In Progress",
                  "Completed",
                  "Cancelled",
                  "Other",
                ].map((name) => ({
                  name,
                  value: jobs.filter((job) => {
                    const status = job.data.status || "Pending";
                    return name === "Other"
                      ? ![
                          "Pending",
                          "In Progress",
                          "Completed",
                          "Cancelled",
                        ].includes(status)
                      : status === name;
                  }).length,
                }))}
                dataKey="value"
                innerRadius={55}
                outerRadius={85}
              >
                {pieColors.map((c) => (
                  <Cell key={c} fill={c} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        )}
      </section>
    </>
  );
}
