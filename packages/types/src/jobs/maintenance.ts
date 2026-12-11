/**
 * Job data for measuring the coverage and type of a project's custom contact fields
 * Used by: contactFieldsQueue worker
 */
export interface ContactFieldsJobData {
  projectId: string;
}
