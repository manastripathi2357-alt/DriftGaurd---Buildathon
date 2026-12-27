import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Metrics } from '../engine/audit';
import type { Service } from '../engine/types';
import { money } from '../lib/format';
import { useAnimatedNumber } from '../lib/motion';

interface Props {
  waste: Metrics['wasteByService'];
  selected: Service | null;
  onSelect: (service: Service | null) => void;
}

export function LeakageChart({ waste, selected, onSelect }: Props) {
  const amount = (service: Service) => waste.find((w) => w.service === service)?.waste ?? 0;
  // Fixed order, so bars grow and shrink in place.
  const target = [
    { service: 'RDS' as const, waste: amount('RDS') },
    { service: 'NAT' as const, waste: amount('NAT') },
    { service: 'EC2' as const, waste: amount('EC2') },
    { service: 'S3' as const, waste: amount('S3') },
    { service: 'EBS' as const, waste: amount('EBS') },
  ];
  // Animated here rather than by Recharts, which hides the labels while bars move.
  const heights = [
    useAnimatedNumber(target[0].waste),
    useAnimatedNumber(target[1].waste),
    useAnimatedNumber(target[2].waste),
    useAnimatedNumber(target[3].waste),
    useAnimatedNumber(target[4].waste),
  ];
  const data = target.map((d, i) => ({ ...d, waste: heights[i] })).filter((d) => d.service !== 'EBS' || d.waste > 0);

  return (
    <section className="card flex min-h-[230px] flex-1 flex-col px-4 pb-2 pt-3" aria-labelledby="leakage-heading">
      <h2 id="leakage-heading" className="text-base font-bold">
        Cost Leakage by Service
      </h2>
      <div
        className="mt-1 min-h-0 flex-1 basis-[180px]"
        role="img"
        aria-label={target.map((d) => `${d.service} ${money(d.waste)} per month`).join(', ')}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 22, right: 0, bottom: 0, left: 0 }} accessibilityLayer={false}>
            <XAxis
              dataKey="service"
              axisLine={{ stroke: '#CBD5E1' }}
              tickLine={false}
              tick={{ fill: '#475569', fontSize: 14 }}
              height={26}
            />
            {/* The floor of 1 keeps the axis valid when every bar is zero. */}
            <YAxis hide domain={[0, (max: number) => Math.max(max, 1)]} />
            <Tooltip
              cursor={{ fill: '#F1F5F9' }}
              contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 14, color: '#0F172A', padding: '6px 10px' }}
              formatter={(value) => [`${money(Number(value), 2)}/mo`, 'Waste']}
            />
            <Bar
              dataKey="waste"
              maxBarSize={40}
              radius={[4, 4, 0, 0]}
              isAnimationActive={false}
              className="cursor-pointer"
              onClick={(d: { payload?: { service: Service } }) => {
                const service = d.payload?.service;
                if (service) onSelect(service === selected ? null : service);
              }}
            >
              {data.map((d) => (
                <Cell key={d.service} fill={selected && selected !== d.service ? '#CBD5E1' : '#334155'} />
              ))}
              <LabelList
                dataKey="waste"
                position="top"
                formatter={(v: number) => money(v)}
                style={{ fill: '#0F172A', fontSize: 14, fontWeight: 700 }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
