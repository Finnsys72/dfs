import { useState, useMemo } from 'react';
import { ArrowLeft, Share2 } from 'lucide-react';
import { AreaChart, Area, ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { CalcSharePanel, buildCalcPDF } from './CalcSharePanel';

interface NPSPensionCalculatorProps {
  onBack: () => void;
}

function fmtINR(num: number): string {
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)} Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(2)} L`;
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
}

function fmtFull(num: number): string {
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
}

interface YearData {
  age: number;
  year: number;
  invested: number;
  corpus: number;
}

export function NPSPensionCalculator({ onBack }: NPSPensionCalculatorProps) {
  const [showShare, setShowShare] = useState(false);
  const [currentAge, setCurrentAge] = useState(30);
  const [retirementAge, setRetirementAge] = useState(60);
  const [monthlyContribution, setMonthlyContribution] = useState(5000);
  const [stepUpPct, setStepUpPct] = useState(5);
  const [returnPct, setReturnPct] = useState(10);

  const handleCurrentAgeChange = (v: number) => {
    setCurrentAge(v);
    if (retirementAge <= v) {
      setRetirementAge(Math.min(v + 1, 75));
    }
  };

  const { yearlyData, totalCorpus, totalInvested, monthlyPension, lumpsum } = useMemo(() => {
    const years = Math.max(1, retirementAge - currentAge);
    const monthlyRate = returnPct / 100 / 12;
    const annualStepUp = stepUpPct / 100;

    let corpus = 0;
    let totalInvested = 0;
    let monthly = monthlyContribution;
    const yearlyData: YearData[] = [];

    for (let y = 1; y <= years; y++) {
      for (let m = 1; m <= 12; m++) {
        corpus = corpus * (1 + monthlyRate) + monthly;
        totalInvested += monthly;
      }
      yearlyData.push({
        age: currentAge + y,
        year: y,
        invested: Math.round(totalInvested),
        corpus: Math.round(corpus),
      });
      monthly = monthly * (1 + annualStepUp);
    }

    const totalCorpus = corpus;
    const lumpsum = totalCorpus * 0.6;
    const annuityCorpus = totalCorpus * 0.4;
    const annuityRate = 0.06 / 12;
    const monthlyPension = annuityRate > 0
      ? annuityCorpus * annuityRate
      : annuityCorpus / (20 * 12);

    return {
      yearlyData,
      totalCorpus: Math.round(totalCorpus),
      totalInvested: Math.round(totalInvested),
      monthlyPension: Math.round(monthlyPension),
      lumpsum: Math.round(lumpsum),
    };
  }, [currentAge, retirementAge, monthlyContribution, stepUpPct, returnPct]);

  const years = retirementAge - currentAge;
  const growth = totalCorpus - totalInvested;
  const investedPct = totalCorpus > 0 ? (totalInvested / totalCorpus) * 100 : 0;

  const chartData = yearlyData.filter((_, i) => {
    if (years <= 20) return true;
    if (years <= 40) return i % 2 === 1;
    return i % 5 === 4;
  });

  const generateHTML = (clientName?: string) => buildCalcPDF({ clientName,
    title: 'NPS Pension Calculator',
    inputs: [
      { label: 'Current Age', value: `${currentAge} years` },
      { label: 'Retirement Age', value: `${retirementAge} years` },
      { label: 'Monthly Contribution', value: fmtFull(monthlyContribution) },
      { label: 'Annual Step-up', value: `${stepUpPct}%` },
      { label: 'Expected Return', value: `${returnPct}% p.a.` },
    ],
    results: [
      { label: 'Years to Retirement', value: `${years} years` },
      { label: 'Total Amount Invested', value: fmtFull(totalInvested) },
      { label: 'Total Growth', value: fmtFull(growth) },
      { label: 'Projected NPS Corpus', value: fmtFull(totalCorpus), highlight: true },
      { label: 'Lump-sum Payout (60%)', value: fmtFull(lumpsum) },
      { label: 'Monthly Pension Estimate (40% annuity @ 6%)', value: fmtFull(monthlyPension), highlight: true },
    ],
  });

  const getTextSummary = () => {
    const date = new Date().toLocaleDateString('en-IN');
    return `*NPS Pension Calculator — Report*\nGenerated on: ${date}\n\n` +
      `*Inputs:*\n• Current Age: ${currentAge} yrs\n• Retirement Age: ${retirementAge} yrs\n• Monthly Contribution: ${fmtFull(monthlyContribution)}\n• Annual Step-up: ${stepUpPct}%\n• Expected Return: ${returnPct}% p.a.\n\n` +
      `*Results:*\n• Years to Retirement: ${years}\n• Total Invested: ${fmtFull(totalInvested)}\n• Total Growth: ${fmtFull(growth)}\n• 🏦 Projected NPS Corpus: ${fmtFull(totalCorpus)}\n• 💰 Lump-sum Payout (60%): ${fmtFull(lumpsum)}\n• 📅 Est. Monthly Pension: ${fmtFull(monthlyPension)}\n\n_NPS illustration only. Annuity rate assumed at 6% p.a. Actual returns may vary._`;
  };

  const sliderRow = (
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    onChange: (v: number) => void,
    display: string,
    marks: string[],
  ) => (
    <div className="bg-white rounded-xl p-4 shadow-sm">
      <label className="text-sm font-medium" style={{ color: 'var(--accent-primary)' }}>{label}</label>
      <div className="flex justify-center my-3">
        <span className="px-6 py-2 border border-gray-300 rounded-lg text-lg font-semibold" style={{ color: 'var(--accent-primary)' }}>
          {display}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-500"
      />
      <div className="flex justify-between text-xs text-gray-400 mt-1">
        {marks.map((m) => <span key={m}>{m}</span>)}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen pb-20" style={{ backgroundColor: 'var(--bg-secondary)' }}>
      <div className="px-4 py-4 flex items-center justify-between sticky top-0 z-40 shadow-md" style={{ backgroundColor: '#F0B90B' }}>
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/10">
            <ArrowLeft className="w-6 h-6 text-black" />
          </button>
          <div>
            <h1 className="text-lg font-bold text-black">NPS Pension Calculator</h1>
            <p className="text-xs text-black/60">Corpus · Pension · Lump-sum</p>
          </div>
        </div>
        <button onClick={() => setShowShare(true)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/10">
          <Share2 className="w-5 h-5 text-black" />
        </button>
      </div>

      <div className="p-4 space-y-4">
        {sliderRow(
          'Your current age (years)', currentAge, 18, 70, 1,
          handleCurrentAgeChange, `${currentAge} yrs`,
          ['18', '25', '35', '45', '55', '70'],
        )}
        {sliderRow(
          'Retirement age (years)', retirementAge,
          currentAge + 1, 75, 1,
          setRetirementAge, `${retirementAge} yrs`,
          [`${currentAge + 1}`, '50', '60', '70', '75'],
        )}
        {sliderRow(
          'Monthly NPS contribution (₹)', monthlyContribution, 500, 100000, 500,
          setMonthlyContribution, fmtFull(monthlyContribution),
          ['₹500', '₹25K', '₹50K', '₹75K', '₹1L'],
        )}
        {sliderRow(
          'Annual step-up in contribution (%)', stepUpPct, 0, 25, 1,
          setStepUpPct, `${stepUpPct}%`,
          ['0%', '5%', '10%', '15%', '20%', '25%'],
        )}
        {sliderRow(
          'Expected annual return (%)', returnPct, 6, 15, 0.5,
          setReturnPct, `${returnPct}% p.a.`,
          ['6%', '8%', '10%', '12%', '14%', '15%'],
        )}

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <h3 className="font-semibold text-gray-900 mb-1 text-center text-base">Projected NPS Corpus at {retirementAge}</h3>
          <p className="text-3xl font-bold text-center mb-1" style={{ color: 'var(--accent-primary)' }}>
            {fmtINR(totalCorpus)}
          </p>
          <p className="text-xs text-gray-400 text-center mb-4">after {years} years of investing</p>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="bg-blue-50 rounded-xl p-3 text-center">
              <p className="text-xs text-blue-500 font-medium mb-1">Lump-sum Payout</p>
              <p className="text-sm font-bold text-gray-900">{fmtINR(lumpsum)}</p>
              <p className="text-[10px] text-gray-400 mt-0.5">60% of corpus</p>
            </div>
            <div className="bg-green-50 rounded-xl p-3 text-center">
              <p className="text-xs text-green-600 font-medium mb-1">Est. Monthly Pension</p>
              <p className="text-sm font-bold text-gray-900">{fmtINR(monthlyPension)}</p>
              <p className="text-[10px] text-gray-400 mt-0.5">40% annuity @ 6%</p>
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-gray-100">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Total invested</span>
              <span className="font-semibold text-blue-500">{fmtINR(totalInvested)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Total growth</span>
              <span className="font-semibold text-green-500">{fmtINR(growth)}</span>
            </div>
          </div>

          <div className="mt-3 h-2 rounded-full overflow-hidden bg-green-100">
            <div className="h-full bg-blue-400 rounded-full" style={{ width: `${investedPct}%` }} />
          </div>
          <div className="flex justify-between text-[10px] text-gray-400 mt-1">
            <span>Invested ({investedPct.toFixed(0)}%)</span>
            <span>Growth ({(100 - investedPct).toFixed(0)}%)</span>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <h3 className="font-semibold text-gray-900 mb-4">Year-by-year Growth</h3>
          <div style={{ height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="corpusGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F0B90B" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#F0B90B" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="investedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" />
                <XAxis
                  dataKey="age"
                  tick={{ fontSize: 10, fill: '#9CA3AF' }}
                  tickFormatter={(v) => `${v}`}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#9CA3AF' }}
                  tickFormatter={(v) => {
                    if (v >= 10000000) return `${(v / 10000000).toFixed(0)}Cr`;
                    if (v >= 100000) return `${(v / 100000).toFixed(0)}L`;
                    return `${(v / 1000).toFixed(0)}K`;
                  }}
                />
                <Tooltip
                  formatter={(value: number, name: string) => [
                    fmtINR(value),
                    name === 'corpus' ? 'Corpus' : 'Invested',
                  ]}
                  labelFormatter={(label) => `Age ${label}`}
                  contentStyle={{ fontSize: 12, borderRadius: 8 }}
                />
                <Area
                  type="monotone"
                  dataKey="invested"
                  stroke="#3B82F6"
                  strokeWidth={1.5}
                  fill="url(#investedGrad)"
                  dot={false}
                  name="invested"
                />
                <Area
                  type="monotone"
                  dataKey="corpus"
                  stroke="#F0B90B"
                  strokeWidth={2}
                  fill="url(#corpusGrad)"
                  dot={false}
                  name="corpus"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-center gap-6 mt-2">
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full" style={{ background: '#F0B90B' }} />
              <span className="text-xs text-gray-500">Corpus</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full bg-blue-400" />
              <span className="text-xs text-gray-500">Amount Invested</span>
            </div>
          </div>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
          <p className="text-xs text-amber-700 leading-relaxed">
            <span className="font-semibold">Disclaimer:</span> This is an illustration only. NPS returns are market-linked and not guaranteed. Monthly pension is estimated assuming 40% of corpus is used to purchase an annuity at 6% p.a. Actual annuity rates vary by insurer and age. Lump-sum withdrawal of up to 60% of corpus is tax-free.
          </p>
        </div>
      </div>

      <CalcSharePanel
        isOpen={showShare}
        onClose={() => setShowShare(false)}
        title="NPS Pension Calculator"
        generateHTML={generateHTML}
        getTextSummary={getTextSummary}
      />
    </div>
  );
}

export default NPSPensionCalculator;
