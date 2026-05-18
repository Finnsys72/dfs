import { useState } from 'react';
import { Eye, FileText, Mail, MessageCircle, X, Loader2 } from 'lucide-react';
import { openMailComposer } from '../../api/services';

export interface CalcRow {
  label: string;
  value: string;
  highlight?: boolean;
  sub?: string;
}

export function buildCalcPDF(opts: {
  title: string;
  inputs: CalcRow[];
  results: CalcRow[];
  notes?: string;
  clientName?: string;
}): string {
  const { title, inputs, results, notes, clientName } = opts;
  const domain = localStorage.getItem('finnsys_base_url') || '';
  const companyName =
    sessionStorage.getItem(`finnsys_company_${domain}`) ||
    localStorage.getItem(`finnsys_company_${domain}`) ||
    'Your Distributor';
  const logoSrc = domain ? `https://${domain}/images/logo.png` : '';
  const arnRaw = localStorage.getItem('finnsys_selected_arn') || '';
  const date = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });

  const mkRows = (rows: CalcRow[]) =>
    rows.map(r =>
      r.highlight
        ? `<tr class="highlight"><td class="label">${r.label}${r.sub ? `<div class="sub">${r.sub}</div>` : ''}</td><td class="value">${r.value}</td></tr>`
        : `<tr><td class="label">${r.label}${r.sub ? `<div class="sub">${r.sub}</div>` : ''}</td><td class="value">${r.value}</td></tr>`
    ).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:Inter,sans-serif;background:#F8F9FA}
  @media print{body{background:#fff}.close-btn{display:none!important}}
  .page{max-width:820px;margin:0 auto;background:#fff;min-height:100vh}
  .header{background:#0B0E11;padding:24px 32px;display:flex;align-items:center;gap:16px}
  .header img{height:48px;object-fit:contain;border-radius:6px}
  .hinfo h1{font-size:20px;font-weight:700;color:#F0B90B}
  .hinfo .co{font-size:13px;color:#94a3b8;margin-top:3px}
  .hinfo .dt{font-size:11px;color:#64748b;margin-top:2px}
  .body{padding:24px 32px}
  .sec-title{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#6b7280;margin:20px 0 10px}
  table{width:100%;border-collapse:collapse}
  tr{border-bottom:1px solid #F3F4F6}
  td{padding:10px 4px;font-size:14px;vertical-align:top}
  td.label{color:#374151;line-height:1.4}
  td.value{text-align:right;font-weight:600;color:#111827;white-space:nowrap;padding-left:16px}
  tr.highlight td{background:#FFFBEB;padding:12px 12px}
  tr.highlight td.label{color:#92400e;font-weight:600}
  tr.highlight td.value{color:#F0B90B;font-size:18px;font-weight:700}
  .sub{font-size:11px;color:#9ca3af;margin-top:2px}
  .footer{padding:16px 32px 32px;border-top:1px solid #E5E7EB;margin-top:24px}
  .footer p{font-size:10px;color:#9ca3af;line-height:1.6}
  .close-btn{position:fixed;top:14px;left:14px;background:#0B0E11;color:#F0B90B;border:none;padding:9px 18px;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer;z-index:9999;box-shadow:0 2px 8px rgba(0,0,0,0.25)}
  .close-btn:hover{background:#1E2329}
  .app-cta{display:flex;align-items:center;justify-content:center;gap:10px;margin:24px 32px 0;padding:14px 24px;background:#0B0E11;border-radius:12px;text-decoration:none;color:#F0B90B;font-size:15px;font-weight:600;letter-spacing:.01em}
  .app-cta svg{flex-shrink:0}
  .app-cta:hover{background:#1a1f26}
  @media print{.app-cta{display:none!important}}
</style>
</head>
<body>
<button class="close-btn" onclick="window.close()">← Close</button>
<div class="page">
  <div class="header">
    ${logoSrc ? `<img src="${logoSrc}" alt="" onerror="this.style.display='none'">` : ''}
    <div class="hinfo">
      <h1>${title}</h1>
      <div class="co">${companyName}${arnRaw && arnRaw !== 'ALL' ? ` | ARN: ${arnRaw}` : ''}</div>
      <div class="dt">Generated on ${date}${clientName ? ` | Client: ${clientName}` : ''} | Powered by Finnsys NEO</div>
    </div>
  </div>
  <div class="body">
    <div class="sec-title">Your Inputs</div>
    <table>${mkRows(inputs)}</table>
    <div class="sec-title">Calculation Results</div>
    <table>${mkRows(results)}</table>
    ${notes ? `<p style="margin-top:16px;font-size:12px;color:#6b7280;">${notes}</p>` : ''}
  </div>
  <a class="app-cta" href="/get-app${domain ? `?domain=${encodeURIComponent(domain)}` : ''}" target="_blank" rel="noopener">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>
    Open our Mobile App
  </a>
  <div class="footer">
    <p>Mutual Fund investments are subject to market risks, read all scheme related documents carefully. The NAVs of the schemes may go up or down depending upon the factors and forces affecting the securities market. The past performance of the mutual funds is not necessarily indicative of future performance of the schemes. This calculator is for illustration purposes only and should not be construed as financial advice.</p>
    <p style="margin-top:6px;">This is an estimate based on assumed rates. Actual returns may vary. | ${companyName}</p>
  </div>
</div>
</body>
</html>`;
}

interface CalcSharePanelProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  generateHTML: (clientName?: string, clientEmail?: string, clientMobile?: string) => string;
  getTextSummary: () => string;
  getEmailContent?: (link: string | null, clientName?: string, clientEmail?: string) => { subject: string; body: string };
  getWhatsAppContent?: (link: string | null, clientName?: string, clientMobile?: string) => string;
}

export function CalcSharePanel({
  isOpen, onClose, title, generateHTML, getTextSummary, getEmailContent, getWhatsAppContent,
}: CalcSharePanelProps) {
  const [step, setStep] = useState<'details' | 'share'>('details');
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientMobile, setClientMobile] = useState('');
  const [uploading, setUploading] = useState<'email' | 'whatsapp' | null>(null);

  if (!isOpen) return null;

  const domain = localStorage.getItem('finnsys_base_url') || '';
  const companyName = sessionStorage.getItem(`finnsys_company_${domain}`) || localStorage.getItem(`finnsys_company_${domain}`) || 'Your Distributor';

  const handleClose = () => {
    setStep('details');
    setClientName('');
    setClientEmail('');
    setClientMobile('');
    onClose();
  };

  const buildIllustrationId = () => {
    const prefix = (clientName || 'UNKN').replace(/\s/g, '').slice(0, 4).toUpperCase();
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    return `${prefix}_${dd}_${hh}${mm}${ss}`;
  };

  const buildShareMetadata = (opts: { emailSent: boolean; whatsappSent: boolean }) => {
    const now = new Date();
    const datetime = now.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    return {
      domain,
      illustration_id: buildIllustrationId(),
      client_name: clientName,
      client_email: clientEmail,
      client_mobile: clientMobile,
      datetime,
      illustration_name: title,
      email_sent: opts.emailSent,
      whatsapp_sent: opts.whatsappSent,
    };
  };

  const uploadAndGetLink = async (logMeta?: ReturnType<typeof buildShareMetadata>): Promise<string | null> => {
    try {
      const html = generateHTML(clientName, clientEmail, clientMobile);
      const res = await fetch('/api/calc/share-html', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html, ...(logMeta || {}) }),
      });
      const data = await res.json();
      if (data.success && data.objectPath) return `${window.location.origin}${data.objectPath}`;
      return null;
    } catch { return null; }
  };

  const open = (html: string) => {
    const win = window.open('', '_blank');
    if (win) { win.document.write(html); win.document.close(); }
  };

  const handlePreview = () => {
    handleClose();
    open(generateHTML(clientName, clientEmail, clientMobile));
  };

  const handlePDF = () => {
    handleClose();
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(generateHTML(clientName, clientEmail, clientMobile));
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 800);
    }
    fetch('/api/google-sheets/illustration-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...buildShareMetadata({ emailSent: false, whatsappSent: false }) }),
    }).catch(() => {});
  };

  const handleEmail = async () => {
    setUploading('email');
    const link = await uploadAndGetLink(buildShareMetadata({ emailSent: true, whatsappSent: false }));
    setUploading(null);
    handleClose();
    let subject: string;
    let body: string;
    if (getEmailContent) {
      ({ subject, body } = getEmailContent(link, clientName, clientEmail));
    } else {
      subject = `${title} — Goal Sheet`;
      const greeting = clientName ? `Dear ${clientName},` : 'Dear Investor,';
      const linkLine = link ? `\n\n🔗 View your Goal Sheet online:\n${link}\n\n(The link is valid for 90 days)` : '';
      body = [
        greeting, ``,
        `Greetings from ${companyName}!`, ``,
        `Please find your personalised Goal Sheet — ${title} — below.`, ``,
        getTextSummary(), linkLine, ``,
        `This is for illustration purposes only. Actual returns may vary based on market conditions.`, ``,
        `Warm Regards,`, companyName,
      ].join('\n');
    }
    openMailComposer(clientEmail || '', subject, body);
  };

  const handleWhatsApp = async () => {
    setUploading('whatsapp');
    const link = await uploadAndGetLink(buildShareMetadata({ emailSent: false, whatsappSent: true }));
    setUploading(null);
    handleClose();
    let text: string;
    if (getWhatsAppContent) {
      text = getWhatsAppContent(link, clientName, clientMobile);
    } else {
      const greeting = clientName ? `Dear ${clientName.split(' ')[0]},` : 'Dear Investor,';
      const linkSection = link ? `\n\n📋 *View Your Goal Sheet:*\n${link}\n_(Link valid for 90 days)_` : '';
      text = [
        `*${title} — Goal Sheet*`, `*${companyName}*`, ``,
        greeting, ``,
        getTextSummary(), linkSection, ``,
        `_This is for illustration purposes only. Actual returns may vary._`,
        `_${companyName}_`,
      ].join('\n');
    }
    const phone = clientMobile ? clientMobile.replace(/\D/g, '').slice(-10) : '';
    const waUrl = phone
      ? `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank');
  };

  const shareButtons = [
    { label: 'Preview', color: '#64748b', textColor: 'white', Icon: Eye, onClick: handlePreview },
    { label: 'PDF', color: '#F0B90B', textColor: 'black', Icon: FileText, onClick: handlePDF },
    { label: 'Email', color: '#3b82f6', textColor: 'white', Icon: Mail, onClick: handleEmail },
    { label: 'WhatsApp', color: '#22c55e', textColor: 'white', Icon: MessageCircle, onClick: handleWhatsApp },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end"
      style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
      onClick={handleClose}
    >
      <div
        className="bg-white rounded-t-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {step === 'details' ? (
          <div className="p-6">
            <div className="flex items-center justify-between mb-5">
              <p className="text-base font-bold text-gray-900">Client Details (Optional)</p>
              <button onClick={handleClose} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
                <X className="w-4 h-4 text-gray-600" />
              </button>
            </div>
            <div className="space-y-3 mb-4">
              <input
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Client Name"
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-amber-400"
              />
              <input
                value={clientEmail}
                onChange={(e) => setClientEmail(e.target.value)}
                placeholder="Client Email"
                type="email"
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-amber-400"
              />
              <input
                value={clientMobile}
                onChange={(e) => setClientMobile(e.target.value)}
                placeholder="Client Mobile"
                type="tel"
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-amber-400"
              />
            </div>
            <button
              onClick={() => setStep('share')}
              className="w-full py-3.5 rounded-xl font-bold text-black text-sm"
              style={{ background: '#F0B90B' }}
            >
              Continue to Share
            </button>
          </div>
        ) : (
          <div className="p-6">
            <div className="flex items-center justify-between mb-1">
              <p className="text-base font-bold text-gray-900">Share Report</p>
              <button onClick={handleClose} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
                <X className="w-4 h-4 text-gray-600" />
              </button>
            </div>
            {clientName && (
              <p className="text-xs text-gray-400 mb-4">For: {clientName}</p>
            )}
            {uploading && (
              <p className="text-xs text-center text-gray-400 mb-3">Generating shareable link… please wait</p>
            )}
            <div className="grid grid-cols-4 gap-3 pb-2">
              {shareButtons.map(({ label, color, textColor, Icon, onClick }) => {
                const isLoading = uploading === label.toLowerCase();
                return (
                  <button
                    key={label}
                    onClick={onClick as () => void}
                    disabled={!!uploading}
                    className="flex flex-col items-center gap-2 p-2 rounded-xl active:opacity-70 transition-opacity disabled:opacity-50"
                  >
                    <div className="w-16 h-16 rounded-full flex items-center justify-center shadow-sm" style={{ backgroundColor: color }}>
                      {isLoading
                        ? <Loader2 className="w-7 h-7 animate-spin" style={{ color: textColor }} />
                        : <Icon className="w-7 h-7" style={{ color: textColor }} />}
                    </div>
                    <span className="text-xs font-medium text-gray-600">{isLoading ? 'Uploading…' : label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default CalcSharePanel;
