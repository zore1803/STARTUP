import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { rupees } from './api.js';

const compact = (n) => (n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : n);

export default function TrendChart({ week, metric }) {
  const isMoney = metric === 'revenue';
  const format = (n) => (isMoney ? rupees(n) : `${n} orders`);
  const data = week.map((d, i) => ({ ...d, day: i === week.length - 1 ? 'Today' : d.day }));
  const values = week.map((d) => d[metric]);
  const best = data[values.indexOf(Math.max(...values))];
  const average = values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0;

  return (
    <>
      <div className="trend" role="img" aria-label={`${isMoney ? 'Revenue' : 'Orders'} for the last 7 days: ${data.map((d) => `${d.day} ${format(d[metric])}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 24, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f07a1c" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#f07a1c" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="#eef0ee" />
            <XAxis dataKey="day" axisLine={false} tickLine={false} tickMargin={10} interval={0} tick={{ fontSize: 12, fill: '#7b827b' }} />
            <YAxis axisLine={false} tickLine={false} width={42} tickFormatter={compact} allowDecimals={false} tick={{ fontSize: 12, fill: '#7b827b' }} />
            <Tooltip
              cursor={{ stroke: '#f07a1c', strokeDasharray: '4 4' }}
              content={({ active, payload }) => active && payload?.length ? (
                <div className="tip">
                  <span>{payload[0].payload.day}</span>
                  <b>{format(payload[0].value)}</b>
                </div>
              ) : null}
            />
            <Area type="monotone" dataKey={metric} stroke="#e8690b" strokeWidth={2.5} fill="url(#trendFill)"
              dot={{ r: 4, fill: '#fff', stroke: '#e8690b', strokeWidth: 2 }}
              activeDot={{ r: 6, fill: '#e8690b', stroke: '#fff', strokeWidth: 2 }} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {best && (
        <div className="trend-foot">
          <div><span className="label">Best day</span><b>{best.day} · {format(best[metric])}</b></div>
          <div><span className="label">Daily average</span><b>{format(average)}</b></div>
        </div>
      )}
    </>
  );
}
