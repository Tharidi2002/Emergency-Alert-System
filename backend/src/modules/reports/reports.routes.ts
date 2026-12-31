import { Router } from 'express';
import { attachActorContext, requireRoles } from '../../middlewares/roleContext';
import {
  exportCsvReport,
  exportPdfReport,
  getCategoryReport,
  getDashboardReport,
  getRegionReport,
  getResourceUtilisationReport,
  getResponseTimeReport,
} from './reports.controller';

const reportsRouter = Router();

// Reporting & analytics endpoints are restricted to authorized officers and administrators
reportsRouter.use(attachActorContext);
reportsRouter.use(requireRoles('Administrator', 'Government_Officer'));

reportsRouter.get('/dashboard', getDashboardReport);
reportsRouter.get('/categories', getCategoryReport);
reportsRouter.get('/response-times', getResponseTimeReport);
reportsRouter.get('/regions', getRegionReport);
reportsRouter.get('/resources', getResourceUtilisationReport);
reportsRouter.get('/export/csv', exportCsvReport);
reportsRouter.get('/export/pdf', exportPdfReport);

export { reportsRouter };
