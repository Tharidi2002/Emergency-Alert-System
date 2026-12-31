import type { AnalyticsDashboardResponse, ReportType } from './reports.types';

interface TableDataset {
  title: string;
  headers: string[];
  rows: string[][];
}

function formatNumber(value: number | null, suffix = ''): string {
  if (value === null || value === undefined) {
    return 'N/A';
  }
  return `${value}${suffix}`;
}

function formatDateShort(iso: string | null): string {
  if (!iso) {
    return 'N/A';
  }
  return iso.slice(0, 16).replace('T', ' ');
}

export function buildReportTable(
  reportType: ReportType,
  data: AnalyticsDashboardResponse,
): TableDataset {
  if (reportType === 'categories') {
    return {
      title: 'Disaster Categories & Severity Report',
      headers: ['Category', 'Disasters', 'Incidents', 'High Severity', 'Avg Resolution (min)'],
      rows: data.byCategory.map((item) => [
        item.category,
        String(item.disasterCount),
        String(item.incidentCount),
        String(item.highSeverityCount),
        formatNumber(item.avgResolutionMinutes),
      ]),
    };
  }

  if (reportType === 'response-times') {
    return {
      title: 'Incident Response Time Report',
      headers: [
        'Incident ID',
        'Incident Name',
        'Category',
        'Status',
        'Verify (min)',
        'Dispatch (min)',
        'Resolve (min)',
      ],
      rows: data.responseTimes.records.map((item) => [
        String(item.incidentId),
        item.name,
        item.category,
        item.status,
        formatNumber(item.verificationMinutes),
        formatNumber(item.dispatchMinutes),
        formatNumber(item.resolutionMinutes),
      ]),
    };
  }

  if (reportType === 'regions') {
    return {
      title: 'Affected Geographical Regions Report',
      headers: ['Region', 'Disasters', 'Incidents', 'Highest Severity', 'Coordinates'],
      rows: data.regions.map((item) => [
        item.regionName,
        String(item.disasterCount),
        String(item.incidentCount),
        item.highestSeverity,
        item.coordinates
          ? `${item.coordinates.latitude.toFixed(4)}, ${item.coordinates.longitude.toFixed(4)}`
          : 'Not recorded',
      ]),
    };
  }

  if (reportType === 'resources') {
    if (data.resources.teams.length > 0) {
      return {
        title: 'Resource & Team Utilisation Report',
        headers: [
          'Responder Team',
          'Authority',
          'Dispatches',
          'Active',
          'Completed',
          'Released',
          'Latest Status',
          'Avg Handle (min)',
        ],
        rows: data.resources.teams.map((item) => [
          item.responderName,
          item.authorityName,
          String(item.totalAssignments),
          String(item.activeAssignments),
          String(item.completedAssignments),
          String(item.releasedAssignments),
          item.latestStatus,
          formatNumber(item.avgHandlingMinutes),
        ]),
      };
    }

    return {
      title: 'Authority Resource Utilisation Report',
      headers: [
        'Authority',
        'Registered',
        'Deployed',
        'Utilisation (%)',
        'Allocations',
        'Dispatches',
        'Completed',
      ],
      rows: data.resources.byAuthority.map((item) => [
        item.authorityName,
        String(item.registeredTeams),
        String(item.deployedTeams),
        `${item.utilisationRatePercent}%`,
        String(item.allocationCount),
        String(item.dispatchCount),
        String(item.completedDispatches),
      ]),
    };
  }

  if (reportType === 'incidents') {
    return {
      title: 'Historical Incidents Report',
      headers: ['Incident ID', 'Name', 'Category', 'Severity', 'Status', 'Disaster', 'Recorded At'],
      rows: data.responseTimes.records.map((item) => [
        String(item.incidentId),
        item.name,
        item.category,
        item.severity,
        item.status,
        item.disasterName ?? 'Unlinked',
        formatDateShort(item.recordedAt),
      ]),
    };
  }

  // If no classified disasters exist yet, fall back to recorded incidents so summary export works
  if (data.disasters.length === 0 && data.responseTimes.records.length > 0) {
    return {
      title: 'Emergency Incident Summary Report',
      headers: ['Incident ID', 'Name', 'Category', 'Severity', 'Status', 'Region', 'Recorded At'],
      rows: data.responseTimes.records.map((item) => [
        String(item.incidentId),
        item.name,
        item.category,
        item.severity,
        item.status,
        item.regionName,
        formatDateShort(item.recordedAt),
      ]),
    };
  }

  return {
    title: 'Disaster Summary Report',
    headers: [
      'Disaster ID',
      'Disaster Name',
      'Category',
      'Severity',
      'Status',
      'Region',
      'Incidents',
      'Created At',
    ],
    rows: data.disasters.map((item) => [
      String(item.disasterId),
      item.disasterName,
      item.category,
      item.severity,
      item.status,
      item.regionName,
      String(item.linkedIncidentCount),
      formatDateShort(item.createdAt),
    ]),
  };
}

// Escape values containing commas, quotes, or newlines for CSV
function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  if (safe.includes(',') || safe.includes('"') || safe.includes('\n') || safe.includes('\r')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsvContent(
  reportType: ReportType,
  data: AnalyticsDashboardResponse,
): string {
  const dataset = buildReportTable(reportType, data);
  const lines = [
    dataset.headers.map(escapeCsvCell).join(','),
    ...dataset.rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return `${lines.join('\r\n')}\r\n`;
}

// Clean text for standard PDF Type1 Helvetica encoding
function cleanPdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) {
    return text;
  }
  return `${text.slice(0, Math.max(1, maxChars - 2))}..`;
}

// Build a clean multi-page PDF 1.4 binary without external dependencies
export function buildPdfBuffer(
  reportType: ReportType,
  data: AnalyticsDashboardResponse,
): Buffer {
  const dataset = buildReportTable(reportType, data);
  const pageWidth = 595;
  const pageHeight = 842;
  const marginX = 40;
  const contentWidth = pageWidth - marginX * 2;
  const colCount = dataset.headers.length;
  const colWidth = contentWidth / colCount;
  const maxCharsPerCell = Math.max(8, Math.floor(colWidth / 5.2));

  const filterParts: string[] = [];
  if (data.filters.from) filterParts.push(`From: ${data.filters.from}`);
  if (data.filters.to) filterParts.push(`To: ${data.filters.to}`);
  if (data.filters.category) filterParts.push(`Category: ${data.filters.category}`);
  if (data.filters.severity) filterParts.push(`Severity: ${data.filters.severity}`);
  if (data.filters.region) filterParts.push(`Region: ${data.filters.region}`);
  const filterLine = filterParts.length > 0 ? filterParts.join(' | ') : 'All recorded periods';

  const pages: string[][] = [];
  let commands: string[] = [];
  let y = pageHeight - 40;

  const drawText = (
    x: number,
    yPos: number,
    text: string,
    size = 9,
    bold = false,
    rgb: [number, number, number] = [0.12, 0.16, 0.23],
  ): void => {
    const font = bold ? '/F2' : '/F1';
    commands.push(
      `BT ${font} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg 1 0 0 1 ${x.toFixed(1)} ${yPos.toFixed(1)} Tm (${cleanPdfText(text)}) Tj ET`,
    );
  };

  const drawRect = (
    x: number,
    yPos: number,
    w: number,
    h: number,
    rgb: [number, number, number],
  ): void => {
    commands.push(
      `${rgb[0]} ${rgb[1]} ${rgb[2]} rg ${x.toFixed(1)} ${yPos.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`,
    );
  };

  const startFirstPage = (): void => {
    commands = [];
    drawRect(0, pageHeight - 76, pageWidth, 76, [0.047, 0.153, 0.259]);
    drawRect(0, pageHeight - 80, pageWidth, 4, [0.992, 0.435, 0.012]);
    drawText(marginX, pageHeight - 34, 'DMEAS - Disaster Management & Emergency Alert System', 13, true, [1, 1, 1]);
    drawText(marginX, pageHeight - 54, dataset.title, 10, false, [0.027, 0.808, 0.996]);

    y = pageHeight - 100;
    drawText(marginX, y, `Generated: ${formatDateShort(data.generatedAt)} UTC`, 8.5, false, [0.35, 0.42, 0.5]);
    y -= 14;
    drawText(marginX, y, `Criteria: ${truncateText(filterLine, 95)}`, 8.5, false, [0.35, 0.42, 0.5]);
    y -= 18;

    drawRect(marginX, y - 34, contentWidth, 34, [0.95, 0.97, 0.99]);
    const summaryText =
      reportType === 'resources'
        ? `Active Now: ${data.resources.currentlyDeployedTeams}/${data.resources.totalRegisteredTeams}   |   ` +
          `Period Deployed: ${data.resources.deployedTeams} (${data.resources.utilisationRatePercent}%)   |   ` +
          `Completed: ${data.resources.completedDispatches}   |   ` +
          `Released: ${data.resources.releasedDispatches}`
        : `Disasters: ${data.summary.totalDisasters}   |   ` +
          `Incidents: ${data.summary.totalIncidents}   |   ` +
          `Resolved: ${data.summary.resolvedIncidents}   |   ` +
          `Avg Dispatch: ${formatNumber(data.summary.avgDispatchMinutes, 'm')}   |   ` +
          `Avg Resolve: ${formatNumber(data.summary.avgResolutionMinutes, 'm')}`;
    drawText(marginX + 10, y - 20, summaryText, 8.5, true, [0.047, 0.153, 0.259]);
    y -= 50;
  };

  const drawTableHeader = (): void => {
    drawRect(marginX, y - 20, contentWidth, 20, [0.047, 0.153, 0.259]);
    for (let i = 0; i < colCount; i += 1) {
      drawText(
        marginX + i * colWidth + 4,
        y - 13,
        truncateText(dataset.headers[i] ?? '', maxCharsPerCell),
        8,
        true,
        [1, 1, 1],
      );
    }
    y -= 20;
  };

  const startNextPage = (): void => {
    pages.push(commands);
    commands = [];
    y = pageHeight - 48;
    drawText(marginX, y, `${dataset.title} (continued)`, 10, true, [0.047, 0.153, 0.259]);
    y -= 18;
    drawTableHeader();
  };

  startFirstPage();
  drawTableHeader();

  dataset.rows.forEach((row, index) => {
    if (y < 68) {
      startNextPage();
    }
    const rowHeight = 18;
    if (index % 2 === 1) {
      drawRect(marginX, y - rowHeight, contentWidth, rowHeight, [0.97, 0.98, 0.99]);
    }
    for (let i = 0; i < colCount; i += 1) {
      drawText(
        marginX + i * colWidth + 4,
        y - 12,
        truncateText(row[i] ?? '', maxCharsPerCell),
        8,
        false,
        [0.12, 0.16, 0.23],
      );
    }
    y -= rowHeight;
  });

  pages.push(commands);

  const totalPages = pages.length;
  pages.forEach((pageCmds, idx) => {
    pageCmds.push(
      `BT /F1 8 Tf 0.45 0.5 0.58 rg 1 0 0 1 ${pageWidth - 105} 24 Tm (Page ${idx + 1} of ${totalPages}) Tj ET`,
    );
  });

  const objects: string[] = [];
  const pageObjIds: number[] = [];

  for (let i = 0; i < pages.length; i += 1) {
    pageObjIds.push(5 + i * 2);
  }

  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`,
  );
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n');
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n');

  pages.forEach((pageCmds, i) => {
    const pageObjId = 5 + i * 2;
    const contentObjId = pageObjId + 1;
    const streamData = pageCmds.join('\n');
    const byteLen = Buffer.byteLength(streamData, 'utf8');

    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentObjId} 0 obj\n<< /Length ${byteLen} >>\nstream\n${streamData}\nendstream\nendobj\n`,
    );
  });

  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n', 'utf8')];
  const offsets: number[] = [0];
  let currentOffset = chunks[0].length;

  for (const obj of objects) {
    offsets.push(currentOffset);
    const buf = Buffer.from(obj, 'utf8');
    chunks.push(buf);
    currentOffset += buf.length;
  }

  const xrefStart = currentOffset;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i < offsets.length; i += 1) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  xrefLines.push(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`,
  );

  chunks.push(Buffer.from(xrefLines.join(''), 'utf8'));
  return Buffer.concat(chunks);
}
