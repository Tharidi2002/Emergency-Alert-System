import type { NextFunction, Request, Response } from 'express';
import { getDisasterChoices } from './incident.review';
import { createIncident, getNewIncidents, getReportOptions } from './incident.service';
import { validateIncident } from './incident.validation';

// TEMPORARY: the TEST_civilian account. Replace with the logged-in user when login is ready.
const TEST_USER_ID = 1;

// Saves a new incident report.
export async function submitIncident(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  const result = validateIncident(request.body);
  if (!result.valid) {
    response.status(400).json({ error: 'Please check the form.', details: result.errors });
    return;
  }

  try {
    const id = await createIncident(result.incident, TEST_USER_ID);
    response.status(201).json({ id, message: 'Incident report submitted.' });
  } catch (error) {
    // Pass the error to the team's shared errorHandler.
    next(error);
  }
}

// Sends the disaster types and severity levels to the form.
export async function listReportOptions(
  _request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    response.json(await getReportOptions());
  } catch (error) {
    next(error);
  }
}

// Sends the list of new reports to the admin.
// TEMPORARY: anyone can open this. Only admins should, once login is ready.
export async function listNewIncidents(
  _request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    response.json(await getNewIncidents());
  } catch (error) {
    next(error);
  }
}

// Sends the existing disasters to the admin's Verify box.
export async function listDisasterChoices(
  _request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    response.json(await getDisasterChoices());
  } catch (error) {
    next(error);
  }
}
