import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import * as XLSX from 'xlsx';
import type {
  AIAnalysisResult,
  PerformanceMetrics,
  ReportConfig,
  TradeRecord,
} from '../types/trading';
import { buildEquityCurve, formatCurrency, formatPrice } from './tradingMath';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderEquityChartDataUrl(trades: TradeRecord[], startingBalance = 100000): string {
  const curve = buildEquityCurve(trades, startingBalance);
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#14151E';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#272833';
  ctx.lineWidth = 1;
  ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);

  const padX = 58;
  const padY = 28;
  const w = canvas.width - padX * 2;
  const h = canvas.height - padY * 2;

  const equities = curve.map((p) => p.equity);
  const minEq = Math.min(...equities);
  const maxEq = Math.max(...equities);
  const span = Math.max(100, maxEq - minEq);

  // Horizontal grid lines
  ctx.strokeStyle = '#232533';
  ctx.fillStyle = '#9294A3';
  ctx.font = '11px monospace';
  for (let i = 0; i <= 4; i++) {
    const y = padY + (h * i) / 4;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(padX + w, y);
    ctx.stroke();
    const val = maxEq - (span * i) / 4;
    ctx.fillText(`$${Math.round(val).toLocaleString()}`, 8, y + 4);
  }

  // Equity polyline
  ctx.beginPath();
  curve.forEach((pt, idx) => {
    const x = padX + (curve.length > 1 ? (w * idx) / (curve.length - 1) : w / 2);
    const y = padY + h - ((pt.equity - minEq) / span) * h;
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  const isPositive = (equities[equities.length - 1] ?? startingBalance) >= startingBalance;
  ctx.strokeStyle = isPositive ? '#6EE7A0' : '#EC5366';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.fillStyle = '#F1F1F5';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('Equity Curve Progression', padX, 18);

  return canvas.toDataURL('image/png');
}

export async function exportTradingReport(params: {
  config: ReportConfig;
  trades: TradeRecord[];
  metrics: PerformanceMetrics;
  aiAnalysis: AIAnalysisResult | null;
}): Promise<string> {
  const { config, trades, metrics, aiAnalysis } = params;
  const dateStamp = new Date().toISOString().slice(0, 10);
  const baseName = `TradeSpace_AI_Report_${config.symbolFilter}_${dateStamp}`;

  if (config.format === 'CSV') {
    const headers = [
      'Ticket ID',
      'Account',
      'Symbol',
      'Side',
      'Lot Size',
      'Entry Price',
      'Exit Price',
      'Stop Loss',
      'Take Profit',
      'Open Time',
      'Close Time',
      'Net PnL',
      'R-Multiple',
      'Status',
      'Setup Tag',
    ];
    const rows = trades.map((t) => [
      t.ticketId,
      t.account,
      t.symbol,
      t.side,
      t.lotSize.toFixed(2),
      formatPrice(t.entryPrice, t.symbol),
      t.exitPrice !== null ? formatPrice(t.exitPrice, t.symbol) : '',
      formatPrice(t.stopLoss, t.symbol),
      formatPrice(t.takeProfit, t.symbol),
      t.openTime,
      t.closeTime ?? '',
      t.netPnl.toFixed(2),
      t.rMultiple.toFixed(2),
      t.status,
      t.setupTag,
    ]);
    const escapeCell = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
    const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');
    triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `${baseName}.csv`);
    return `${baseName}.csv`;
  }

  if (config.format === 'XLSX') {
    const wb = XLSX.utils.book_new();
    const summaryData = [
      ['TradeSpace AI — Performance Report', ''],
      ['Date Range', `${config.startDate} to ${config.endDate}`],
      ['Account', config.account],
      ['Instrument Filter', config.symbolFilter],
      ['Win Rate (%)', `${metrics.winRate}%`],
      ['Net Profit ($)', metrics.netProfit],
      ['Account Balance ($)', metrics.accountBalance],
      ['Profit Factor', metrics.profitFactor],
      ['Max Drawdown (%)', `${metrics.maxDrawdownPct}%`],
      ['Total Trades', metrics.totalTrades],
      ['Winning Trades', metrics.winningTrades],
      ['Losing Trades', metrics.losingTrades],
    ];
    if (config.includeAiConclusion && aiAnalysis) {
      summaryData.push(['AI Provider', `${aiAnalysis.provider} (${aiAnalysis.model})`]);
      summaryData.push(['AI Trend', aiAnalysis.trend]);
      summaryData.push(['AI Conclusion', aiAnalysis.conclusion]);
    }
    const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

    const ledgerRows = trades.map((t) => ({
      'Ticket ID': t.ticketId,
      Account: t.account,
      Symbol: t.symbol,
      Side: t.side,
      Lots: t.lotSize,
      Entry: t.entryPrice,
      Exit: t.exitPrice ?? 'Open',
      'Stop Loss': t.stopLoss,
      'Take Profit': t.takeProfit,
      'Open Time': t.openTime,
      'Close Time': t.closeTime ?? 'Open',
      'Net P&L ($)': t.netPnl,
      'R-Multiple': t.rMultiple,
      Status: t.status,
      Setup: t.setupTag,
    }));
    const wsTrades = XLSX.utils.json_to_sheet(ledgerRows);
    XLSX.utils.book_append_sheet(wb, wsTrades, 'Trade Ledger');

    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    triggerDownload(
      new Blob([out], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      `${baseName}.xlsx`
    );
    return `${baseName}.xlsx`;
  }

  if (config.format === 'DOCX') {
    const summaryRows = [
      ['Win Rate', `${metrics.winRate}%`, 'Net Profit', formatCurrency(metrics.netProfit)],
      ['Account Balance', formatCurrency(metrics.accountBalance, false), 'Profit Factor', String(metrics.profitFactor)],
      ['Max Drawdown', `-${metrics.maxDrawdownPct}%`, 'Total Trades', `${metrics.totalTrades} (${metrics.winningTrades}W / ${metrics.losingTrades}L)`],
    ];

    const kpiTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: summaryRows.map(
        (cols) =>
          new TableRow({
            children: cols.map(
              (cell) =>
                new TableCell({
                  children: [new Paragraph({ children: [new TextRun({ text: cell, size: 20 })] })],
                })
            ),
          })
      ),
    });

    const tradeHeader = new TableRow({
      children: ['Ticket', 'Symbol', 'Side', 'Lots', 'Entry', 'Exit', 'Net P&L', 'Status'].map(
        (h) =>
          new TableCell({
            children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 18 })] })],
          })
      ),
    });

    const tradeRows = trades.slice(0, 40).map(
      (t) =>
        new TableRow({
          children: [
            t.ticketId,
            t.symbol,
            t.side,
            t.lotSize.toFixed(2),
            formatPrice(t.entryPrice, t.symbol),
            t.exitPrice !== null ? formatPrice(t.exitPrice, t.symbol) : 'Open',
            formatCurrency(t.netPnl),
            t.status,
          ].map(
            (val) =>
              new TableCell({
                children: [new Paragraph({ children: [new TextRun({ text: val, size: 18 })] })],
              })
          ),
        })
    );

    const children: Array<Paragraph | Table> = [
      new Paragraph({
        text: 'TradeSpace AI — Personal Trading Performance Report',
        heading: HeadingLevel.HEADING_1,
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: `Period: ${config.startDate} to ${config.endDate}  |  Account: ${config.account}  |  Instrument: ${config.symbolFilter}`,
            size: 20,
            color: '555555',
          }),
        ],
      }),
      new Paragraph({ text: '' }),
      new Paragraph({ text: 'Executive Performance Summary', heading: HeadingLevel.HEADING_2 }),
      kpiTable,
      new Paragraph({ text: '' }),
    ];

    if (config.includeAiConclusion && aiAnalysis) {
      children.push(
        new Paragraph({ text: 'AI Market Analyst Conclusion', heading: HeadingLevel.HEADING_2 }),
        new Paragraph({
          children: [
            new TextRun({
              text: `${aiAnalysis.symbol} (${aiAnalysis.timeframe}) · ${aiAnalysis.provider.toUpperCase()} / ${aiAnalysis.model}`,
              bold: true,
              size: 20,
            }),
          ],
        }),
        new Paragraph({ text: aiAnalysis.conclusion }),
        new Paragraph({ text: '' })
      );
    }

    children.push(
      new Paragraph({ text: 'Executed Trade Ledger', heading: HeadingLevel.HEADING_2 }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [tradeHeader, ...tradeRows],
      })
    );

    const doc = new Document({ sections: [{ children }] });
    const blob = await Packer.toBlob(doc);
    triggerDownload(blob, `${baseName}.docx`);
    return `${baseName}.docx`;
  }

  // Default: PDF
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFillColor(13, 14, 22);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 64, 'F');
  doc.setTextColor(241, 241, 245);
  doc.setFontSize(16);
  doc.text('TradeSpace AI — Trading Performance Report', 32, 30);
  doc.setFontSize(9.5);
  doc.setTextColor(146, 148, 163);
  doc.text(
    `Period: ${config.startDate} to ${config.endDate}  |  Account: ${config.account}  |  Filter: ${config.symbolFilter}  |  Generated: ${new Date().toUTCString()}`,
    32,
    48
  );

  let cursorY = 86;

  autoTable(doc, {
    startY: cursorY,
    head: [['Win Rate', 'Net Profit', 'Account Balance', 'Profit Factor', 'Max Drawdown', 'Total Trades', 'Wins / Losses']],
    body: [
      [
        `${metrics.winRate}%`,
        formatCurrency(metrics.netProfit),
        formatCurrency(metrics.accountBalance, false),
        String(metrics.profitFactor),
        `-${metrics.maxDrawdownPct}%`,
        String(metrics.totalTrades),
        `${metrics.winningTrades}W / ${metrics.losingTrades}L`,
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [23, 24, 34], textColor: [241, 241, 245], fontSize: 9 },
    bodyStyles: { fontSize: 10, textColor: [20, 21, 30] },
    margin: { left: 32, right: 32 },
  });

  cursorY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 140;
  cursorY += 16;

  if (config.includeCharts) {
    const chartImg = renderEquityChartDataUrl(trades, metrics.startingBalance);
    if (chartImg) {
      doc.addImage(chartImg, 'PNG', 32, cursorY, 775, 160);
      cursorY += 176;
    }
  }

  if (config.includeAiConclusion && aiAnalysis) {
    doc.setFontSize(11);
    doc.setTextColor(20, 21, 30);
    doc.text(`AI Market Conclusion (${aiAnalysis.symbol} ${aiAnalysis.timeframe} · ${aiAnalysis.model})`, 32, cursorY);
    cursorY += 14;
    doc.setFontSize(9);
    doc.setTextColor(60, 62, 74);
    const wrapped = doc.splitTextToSize(aiAnalysis.conclusion, 770) as string[];
    doc.text(wrapped, 32, cursorY);
    cursorY += wrapped.length * 12 + 12;
  }

  autoTable(doc, {
    startY: cursorY,
    head: [['Ticket ID', 'Symbol', 'Side', 'Lots', 'Entry', 'Exit', 'SL', 'TP', 'Open Time', 'Net P&L', 'Status']],
    body: trades.map((t) => [
      t.ticketId,
      t.symbol,
      t.side,
      t.lotSize.toFixed(2),
      formatPrice(t.entryPrice, t.symbol),
      t.exitPrice !== null ? formatPrice(t.exitPrice, t.symbol) : 'Open',
      formatPrice(t.stopLoss, t.symbol),
      formatPrice(t.takeProfit, t.symbol),
      t.openTime.slice(0, 16).replace('T', ' '),
      formatCurrency(t.netPnl),
      t.status,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [23, 24, 34], textColor: [241, 241, 245], fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
    margin: { left: 32, right: 32 },
  });

  doc.save(`${baseName}.pdf`);
  return `${baseName}.pdf`;
}
