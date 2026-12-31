import type { NextFunction, Request, Response } from 'express';
import type { ActorContext, RequestWithActor } from '../../middlewares/roleContext';
import { writeAudit } from '../../services/currentUser';
import { HttpError } from '../../utils/httpError';
import { buildCsvContent, buildPdfBuffer, buildReportTable } from './reports.export';
import { getAnalyticsDashboard } from './reports.service';
import {
  VALID_REPORT_TYPES,
  type ReportFilters,
  type ReportType,
} from './reports.types';

function requireActor(request: Request): ActorContext {
  const actor = (request as RequestWithActor).actor;
  if (!actor) {
    throw new HttpError(401, 'Authentication is required for reporting endpoints.');
  }
  return actor;
}

function readQueryText(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseDateFilter(value: unknown, fieldName: string): string | undefined {
  const text = readQueryText(value);
  if (!text) {
    return undefined;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw new HttpError(400, `${fieldName} must be in YYYY-MM-DD format.`);
  }
  const parsed = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    throw new HttpError(400, `${fieldName} is not a valid date.`);
  }
  return text;
}

function parseFilters(request: Request): ReportFilters {
  const from = parseDateFilter(request.query.from, 'from');
  const to = parseDateFilter(request.query.to, 'to');
  if (from && to && from > to) {
    throw new HttpError(400, 'from date cannot be later than to date.');
  }

  return {
    from,
    to,
    category: readQueryText(request.query.category),
    severity: readQueryText(request.query.severity),
    region: readQueryText(request.query.region),
  };
}

function parseReportType(value: unknown): ReportType {
  const raw = readQueryText(value) ?? 'summary';
  if (!VALID_REPORT_TYPES.includes(raw as ReportType)) {
    throw new HttpError(
      400,
      `reportType must be one of ${VALID_REPORT_TYPES.join(', ')}.`,
    );
  }
  return raw as ReportType;
}

export async function getDashboardReport(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const filters = parseFilters(request);
    const data = await getAnalyticsDashboard(filters, requireActor(request));
    response.status(200).json(data);
  } catch (error) {
    next(error);
  }
}

export async function getCategoryReport(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const filters = parseFilters(request);
    const data = await getAnalyticsDashboard(filters, requireActor(request));
    response.status(200).json({
      generatedAt: data.generatedAt,
      filters: data.filters,
      byCategory: data.byCategory,
      bySeverity: data.bySeverity,
    });
  } catch (error) {
    next(error);
  }
}

export async function getResponseTimeReport(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const filters = parseFilters(request);
    const data = await getAnalyticsDashboard(filters, requireActor(request));
    response.status(200).json({
      generatedAt: data.generatedAt,
      filters: data.filters,
      responseTimes: data.responseTimes,
    });
  } catch (error) {
    next(error);
  }
}

export async function getRegionReport(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const filters = parseFilters(request);
    const data = await getAnalyticsDashboard(filters, requireActor(request));
    response.status(200).json({
      generatedAt: data.generatedAt,
      filters: data.filters,
      regions: data.regions,
    });
  } catch (error) {
    next(error);
  }
}

export async function getResourceUtilisationReport(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const filters = parseFilters(request);
    const data = await getAnalyticsDashboard(filters, requireActor(request));
    response.status(200).json({
      generatedAt: data.generatedAt,
      filters: data.filters,
      resources: data.resources,
    });
  } catch (error) {
    next(error);
  }
}

export async function exportCsvReport(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const filters = parseFilters(request);
    const reportType = parseReportType(request.query.reportType);
    const data = await getAnalyticsDashboard(filters, requireActor(request));
    const table = buildReportTable(reportType, data);

    if (table.rows.length === 0) {
      throw new HttpError(404, 'No matching records found for the selected criteria.');
    }

    const csv = buildCsvContent(reportType, data);
    const dateStamp = new Date().toISOString().slice(0, 10);
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="dmeas-${reportType}-report-${dateStamp}.csv"`,
    );
    await writeAudit(request, {
      actionCode: 'reports.export.csv',
      targetType: 'report',
      targetId: reportType,
      description: `Exported ${reportType} CSV report (${table.rows.length} rows).`,
      metadata: { reportType, rowCount: table.rows.length, filters },
    });
    response.status(200).send(csv);
  } catch (error) {
    next(error);
  }
}

export async function exportPdfReport(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const filters = parseFilters(request);
    const reportType = parseReportType(request.query.reportType);
    const data = await getAnalyticsDashboard(filters, requireActor(request));
    const table = buildReportTable(reportType, data);

    if (table.rows.length === 0) {
      throw new HttpError(404, 'No matching records found for the selected criteria.');
    }

    const pdf = buildPdfBuffer(reportType, data);
    const dateStamp = new Date().toISOString().slice(0, 10);
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="dmeas-${reportType}-report-${dateStamp}.pdf"`,
    );
    await writeAudit(request, {
      actionCode: 'reports.export.pdf',
      targetType: 'report',
      targetId: reportType,
      description: `Exported ${reportType} PDF report (${table.rows.length} rows).`,
      metadata: { reportType, rowCount: table.rows.length, filters },
    });
    response.status(200).send(pdf);
  } catch (error) {
    next(error);
  }
}
