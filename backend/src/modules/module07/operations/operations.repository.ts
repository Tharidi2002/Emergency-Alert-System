import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../../../config/db';

export interface TeamAssignment {
  assignmentId: number;
  incidentAllocationId: number;
  responderId: number;
  responderUsername: string;
  statusId: number;
}

type TeamAssignmentRow = TeamAssignment & RowDataPacket;

export async function findAuthorityTeamAssignments(
  authorityTypeId: number | null,
): Promise<TeamAssignment[]> {
  const authorityFilter = authorityTypeId === null ? '' : 'AND responder_info.AuthorityTypeID = ?';
  const parameters = authorityTypeId === null ? [] : [authorityTypeId];
  const [rows] = await pool.query<TeamAssignmentRow[]>(
    `SELECT ta.TA_ID AS assignmentId,
            ta.AL_ID AS incidentAllocationId,
            ta.AllocatedTo AS responderId,
            responder.Username AS responderUsername,
            ta.CurrentStatusID AS statusId
     FROM team_allocation ta
     INNER JOIN users responder ON responder.U_ID = ta.AllocatedTo
     INNER JOIN user_info responder_info ON responder_info.U_ID = responder.U_ID
     WHERE 1 = 1 ${authorityFilter}
     ORDER BY ta.AddedAt DESC`,
    parameters,
  );

  return rows;
}

export async function findResponderAssignments(responderId: number): Promise<TeamAssignment[]> {
  const [rows] = await pool.query<TeamAssignmentRow[]>(
    `SELECT ta.TA_ID AS assignmentId,
            ta.AL_ID AS incidentAllocationId,
            ta.AllocatedTo AS responderId,
            responder.Username AS responderUsername,
            ta.CurrentStatusID AS statusId
     FROM team_allocation ta
     INNER JOIN users responder ON responder.U_ID = ta.AllocatedTo
     WHERE ta.AllocatedTo = ?
     ORDER BY ta.AddedAt DESC`,
    [responderId],
  );

  return rows;
}
