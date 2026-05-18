import { useState, useMemo } from 'react';
import { ArrowLeft, Share2 } from 'lucide-react';
import { CalcSharePanel, buildCalcPDF } from './CalcSharePanel';

interface LoanEMICalculatorProps {
  onBack: () => void;
}

type LoanType = 'home' | 'personal' | 'car' | 'education';

const loanDefaults: Record<LoanType, { amount: number; rate: number; tenure: number; maxAmount: number }> = {
  home: { amount: 5000000, rate: 8.5, tenure: 20, maxAmount: 100000000 },
  personal: { amount: 2500000, rate: 12.5, tenure: 5, maxAmount: 10000000 },
  car: { amount: 1000000, rate: 9.5, tenure: 7, maxAmount: 10000000 },
  education: { amount: 1500000, rate: 10.5, tenure: 10, maxAmount: 50000000 },
};

const loanNames: Record<LoanType, string> = { home: 'Home Loan', personal: 'Personal Loan', car: 'Car Loan', education: 'Education Loan' };

const fmtShort = (num: number): string => {
  if (num >= 10000000) return `${(num / 10000000).toFixed(2)} Cr`;
  if (num >= 100000) return `${(num / 100000).toFixed(2)} L`;
  if (num >= 1000) return `${(num / 1000).toFixed(2)} K`;
  return num.toFixed(0);
};
const fmt = (num: number): string => `Rs. ${new Intl.NumberFormat('en-IN').format(Math.round(num))}`;

export default function LoanEMICalculator({ onBack }: LoanEMICalculatorProps) {
  const [showShare, setShowShare] = useState(false);
  const [loanType, setLoanType] = useState<LoanType>('home');
  const [loanAmount, setLoanAmount] = useState(loanDefaults.home.amount);
  const [interestRate, setInterestRate] = useState(loanDefaults.home.rate);
  const [tenure, setTenure] = useState(loanDefaults.home.tenure);
  const [tenureType, setTenureType] = useState<'years' | 'months'>('years');

  const handleLoanTypeChange = (type: LoanType) => {
    setLoanType(type);
    setLoanAmount(loanDefaults[type].amount);
    setInterestRate(loanDefaults[type].rate);
    setTenure(loanDefaults[type].tenure);
    setTenureType('years');
  };

  const calculations = useMemo(() => {
    const months = tenureType === 'years' ? tenure * 12 : tenure;
    const monthlyRate = interestRate / 100 / 12;
    if (monthlyRate === 0) return { emi: loanAmount / months, totalInterest: 0, totalPayment: loanAmount, months };
    const emi = loanAmount * monthlyRate * Math.pow(1 + monthlyRate, months) / (Math.pow(1 + monthlyRate, months) - 1);
    const totalPayment = emi * months;
    return { emi, totalInterest: totalPayment - loanAmount, totalPayment, months };
  }, [loanAmount, interestRate, tenure, tenureType]);

  const principalPercent = (loanAmount / calculations.totalPayment) * 100;
  const maxTenure = tenureType === 'years' ? 30 : 360;

  const generateHTML = (clientName?: string) => buildCalcPDF({ clientName,
    title: `Loan EMI Calculator — ${loanNames[loanType]}`,
    inputs: [
      { label: 'Loan Type', value: loanNames[loanType] },
      { label: 'Loan Amount', value: fmt(loanAmount) },
      { label: 'Interest Rate', value: `${interestRate}% p.a.` },
      { label: 'Loan Tenure', value: `${tenure} ${tenureType === 'years' ? 'Years' : 'Months'} (${calculations.months} months)` },
    ],
    results: [
      { label: 'Monthly EMI', value: fmt(calculations.emi), highlight: true },
      { label: `Principal Amount (${principalPercent.toFixed(1)}%)`, value: fmt(loanAmount) },
      { label: `Interest Amount (${(100 - principalPercent).toFixed(1)}%)`, value: fmt(calculations.totalInterest) },
      { label: 'Total Payment (Principal + Interest)', value: fmt(calculations.totalPayment) },
    ],
    notes: 'This is an estimate. Actual EMI may vary based on lender terms, processing fees, and other charges.',
  });

  const getTextSummary = () => {
    const date = new Date().toLocaleDateString('en-IN');
    return `*Loan EMI Calculator — ${loanNames[loanType]}*\nGenerated on: ${date}\n\n` +
      `*Loan Details:*\n• Amount: ${fmt(loanAmount)}\n• Interest Rate: ${interestRate}% p.a.\n• Tenure: ${tenure} ${tenureType} (${calculations.months} months)\n\n` +
      `*Results:*\n• Principal: ${fmt(loanAmount)} (${principalPercent.toFixed(1)}%)\n• Total Interest: ${fmt(calculations.totalInterest)} (${(100 - principalPercent).toFixed(1)}%)\n• Total Payment: ${fmt(calculations.totalPayment)}\n\n` +
      `💰 *Monthly EMI: ${fmt(calculations.emi)}*\n\n_This is an estimate. Actual EMI may vary based on lender terms._`;
  };

  const loanTabs: { id: LoanType; label: string }[] = [
    { id: 'home', label: 'Home Loan' }, { id: 'personal', label: 'Personal Loan' },
    { id: 'car', label: 'Car Loan' }, { id: 'education', label: 'Education Loan' },
  ];

  return (
    <div className="flex flex-col min-h-screen" style={{ backgroundColor: 'var(--bg-secondary)' }}>
      <div className="sticky top-0 z-40 flex items-center justify-between px-4 py-3" style={{ backgroundColor: 'var(--accent-primary)' }}>
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-1"><ArrowLeft className="w-6 h-6 text-black" /></button>
          <h1 className="text-lg font-semibold text-black">Loan EMI Calculator</h1>
        </div>
        <button onClick={() => setShowShare(true)} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-black/10">
          <Share2 className="w-5 h-5 text-black" />
        </button>
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-4 pb-24">
        <div className="flex bg-gray-100 rounded-2xl p-1.5 gap-1 overflow-x-auto">
          {loanTabs.map((tab) => (
            <button key={tab.id} onClick={() => handleLoanTypeChange(tab.id)}
              className={`flex-1 px-3 py-2 text-xs rounded-xl whitespace-nowrap transition-all duration-200 ${loanType === tab.id ? 'bg-white shadow font-semibold text-gray-900' : 'text-gray-400 font-medium'}`}>
              {tab.label}
            </button>
          ))}
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="block text-sm font-medium mb-2" style={{ color: 'var(--accent-primary)' }}>{loanTabs.find(t => t.id === loanType)?.label} Amount (Rs)</label>
          <div className="flex items-center justify-center mb-2"><div className="bg-gray-100 rounded-lg px-6 py-3"><span className="text-xl font-bold text-gray-900">{fmtShort(loanAmount)}</span></div></div>
          <input type="range" min={100000} max={loanDefaults[loanType].maxAmount} step={100000} value={loanAmount} onChange={(e) => setLoanAmount(Number(e.target.value))} className="w-full accent-yellow-500" />
          <div className="flex justify-between text-xs text-gray-500 mt-1"><span>1 Lakh</span><span>{fmtShort(loanDefaults[loanType].maxAmount)}</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <label className="block text-sm font-medium mb-2" style={{ color: 'var(--accent-primary)' }}>Interest Rate (% per annum)</label>
          <div className="flex items-center justify-center mb-2"><div className="bg-gray-100 rounded-lg px-6 py-3"><span className="text-xl font-bold text-gray-900">{interestRate}%</span></div></div>
          <input type="range" min={5} max={20} step={0.1} value={interestRate} onChange={(e) => setInterestRate(Number(e.target.value))} className="w-full accent-yellow-500" />
          <div className="flex justify-between text-xs text-gray-500 mt-1"><span>5%</span><span>20%</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm font-medium" style={{ color: 'var(--accent-primary)' }}>Loan Tenure</label>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="radio" name="tenureType" checked={tenureType === 'years'} onChange={() => { setTenureType('years'); setTenure(Math.min(tenure, 30)); }} className="accent-yellow-500" />
                <span className="text-sm text-gray-700">Years</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="radio" name="tenureType" checked={tenureType === 'months'} onChange={() => { setTenureType('months'); setTenure(Math.min(tenure * 12, 360)); }} className="accent-yellow-500" />
                <span className="text-sm text-gray-700">Months</span>
              </label>
            </div>
          </div>
          <div className="flex items-center justify-center mb-2"><div className="bg-gray-100 rounded-lg px-6 py-3"><span className="text-xl font-bold text-gray-900">{tenure} {tenureType === 'years' ? 'Years' : 'Months'}</span></div></div>
          <input type="range" min={1} max={maxTenure} step={1} value={tenure} onChange={(e) => setTenure(Number(e.target.value))} className="w-full accent-yellow-500" />
          <div className="flex justify-between text-xs text-gray-500 mt-1"><span>1</span><span>{maxTenure}</span></div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm">
          <h3 className="font-semibold text-gray-900 mb-4 text-center">Break-up of Total Payment</h3>
          <div className="flex justify-center mb-4">
            <div className="relative w-48 h-48">
              <svg viewBox="0 0 36 36" className="w-full h-full">
                <circle cx="18" cy="18" r="14" fill="#84cc16" />
                <circle cx="18" cy="18" r="14" fill="transparent" stroke="#60a5fa" strokeWidth="28" strokeDasharray={`${principalPercent * 0.88} ${100}`} strokeDashoffset="0" transform="rotate(-90 18 18)" />
              </svg>
            </div>
          </div>
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between px-2 py-2 border-b border-gray-100">
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-blue-400"></div><span className="text-sm text-gray-700">Principal Amount</span></div>
              <span className="text-base font-bold text-gray-900">{fmt(loanAmount)}</span>
            </div>
            <div className="flex items-center justify-between px-2 py-2">
              <div className="flex items-center gap-2"><div className="w-3 h-3 rounded-full bg-lime-500"></div><span className="text-sm text-gray-700">Interest Amount</span></div>
              <span className="text-base font-bold text-gray-900">{fmt(calculations.totalInterest)}</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-sm space-y-4">
          <div className="text-center border-b border-gray-100 pb-3"><p className="text-sm text-gray-500 mb-1">Monthly Payment (EMI)</p><p className="text-2xl font-bold" style={{ color: 'var(--accent-primary)' }}>{fmt(calculations.emi)}</p></div>
          <div className="text-center border-b border-gray-100 pb-3"><p className="text-sm text-gray-500 mb-1">Total Interest Payable</p><p className="text-xl font-bold text-red-500">{fmt(calculations.totalInterest)}</p></div>
          <div className="text-center"><p className="text-sm text-gray-500 mb-1">Total Payment (Principal + Interest)</p><p className="text-xl font-bold text-gray-900">{fmt(calculations.totalPayment)}</p></div>
        </div>
      </div>

      <CalcSharePanel
        isOpen={showShare}
        onClose={() => setShowShare(false)}
        title={`Loan EMI Calculator — ${loanNames[loanType]}`}
        generateHTML={generateHTML}
        getTextSummary={getTextSummary}
      />
    </div>
  );
}
