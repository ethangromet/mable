// Builds dist/seed.json: the sample "Product Roadmap" base (tables, views, records).
// Links are written on both sides so inverse fields stay consistent.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'seed.json');

const ch = (id, name, color) => ({ id, name, color });

// ---------- Tables ----------
const T = {
  id: 'tblTasks', name: 'Tasks', order: 1, primaryFieldId: 'fldTaskName',
  fields: [
    { id: 'fldTaskName', name: 'Name', type: 'text', options: {} },
    { id: 'fldTaskStatus', name: 'Status', type: 'singleSelect', options: { choices: [
      ch('selBacklog', 'Backlog', 'gray'), ch('selPlanned', 'Planned', 'blue'), ch('selInProg', 'In progress', 'yellow'),
      ch('selReview', 'In review', 'purple'), ch('selDone', 'Done', 'green')] } },
    { id: 'fldTaskPriority', name: 'Priority', type: 'singleSelect', options: { choices: [
      ch('selHigh', 'High', 'red'), ch('selMed', 'Medium', 'orange'), ch('selLow', 'Low', 'cyan')] } },
    { id: 'fldTaskAssignee', name: 'Assignee', type: 'link', options: { tableId: 'tblTeam', inverseFieldId: 'fldTeamTasks', single: true } },
    { id: 'fldTaskProject', name: 'Project', type: 'link', options: { tableId: 'tblProjects', inverseFieldId: 'fldProjTasks', single: true } },
    { id: 'fldTaskStart', name: 'Start date', type: 'date', options: { dateFormat: 'local', includeTime: false } },
    { id: 'fldTaskDue', name: 'Due date', type: 'date', options: { dateFormat: 'local', includeTime: false } },
    { id: 'fldTaskDaysLeft', name: 'Days left', type: 'formula', options: { formula: 'IF(AND({Due date}, {Status} != "Done"), DATETIME_DIFF({Due date}, TODAY(), "days"), BLANK())', format: 'number', precision: 0 } },
    { id: 'fldTaskEst', name: 'Estimate (hrs)', type: 'number', options: { precision: 0 } },
    { id: 'fldTaskTags', name: 'Tags', type: 'multipleSelect', options: { choices: [
      ch('selDesign', 'Design', 'pink'), ch('selEng', 'Engineering', 'blue'), ch('selMkt', 'Marketing', 'orange'),
      ch('selResearch', 'Research', 'teal'), ch('selQA', 'QA', 'purple')] } },
    { id: 'fldTaskBlocked', name: 'Blocked', type: 'checkbox', options: {} },
    { id: 'fldTaskProjStatus', name: 'Project status', type: 'lookup', options: { linkFieldId: 'fldTaskProject', fieldId: 'fldProjStatus' } },
    { id: 'fldTaskNotes', name: 'Notes', type: 'longText', options: {} },
    { id: 'fldTaskFiles', name: 'Attachments', type: 'attachment', options: {} },
    { id: 'fldTaskIsDone', name: 'Is done', type: 'formula', options: { formula: 'IF({Status} = "Done", 1, 0)', format: 'number', precision: 0 }, desc: 'Helper for the Progress rollup on Projects.' },
  ],
};
const P = {
  id: 'tblProjects', name: 'Projects', order: 2, primaryFieldId: 'fldProjName',
  fields: [
    { id: 'fldProjName', name: 'Name', type: 'text', options: {} },
    { id: 'fldProjStatus', name: 'Status', type: 'singleSelect', options: { choices: [
      ch('selPlanning', 'Planning', 'cyan'), ch('selActive', 'Active', 'green'), ch('selRisk', 'At risk', 'red'), ch('selShipped', 'Shipped', 'purple')] } },
    { id: 'fldProjOwner', name: 'Owner', type: 'link', options: { tableId: 'tblTeam', inverseFieldId: 'fldTeamProjects', single: true } },
    { id: 'fldProjStart', name: 'Kickoff', type: 'date', options: { dateFormat: 'local', includeTime: false } },
    { id: 'fldProjLaunch', name: 'Launch', type: 'date', options: { dateFormat: 'local', includeTime: false } },
    { id: 'fldProjBudget', name: 'Budget', type: 'currency', options: { symbol: '$', precision: 0 } },
    { id: 'fldProjTasks', name: 'Tasks', type: 'link', options: { tableId: 'tblTasks', inverseFieldId: 'fldTaskProject', single: false } },
    { id: 'fldProjTaskCount', name: 'Task count', type: 'count', options: { linkFieldId: 'fldProjTasks' } },
    { id: 'fldProjDone', name: 'Tasks done', type: 'rollup', options: { linkFieldId: 'fldProjTasks', fieldId: 'fldTaskIsDone', fn: 'SUM', format: 'number', precision: 0 } },
    { id: 'fldProjProgress', name: 'Progress', type: 'formula', options: { formula: 'IF({Task count}, {Tasks done} / {Task count}, 0)', format: 'percent', precision: 0 } },
    { id: 'fldProjHours', name: 'Hours planned', type: 'rollup', options: { linkFieldId: 'fldProjTasks', fieldId: 'fldTaskEst', fn: 'SUM', format: 'number', precision: 0 } },
    { id: 'fldProjSummary', name: 'Summary', type: 'longText', options: {} },
    { id: 'fldProjCover', name: 'Cover', type: 'attachment', options: {} },
  ],
};
const M = {
  id: 'tblTeam', name: 'Team', order: 3, primaryFieldId: 'fldTeamName',
  fields: [
    { id: 'fldTeamName', name: 'Name', type: 'text', options: {} },
    { id: 'fldTeamRole', name: 'Role', type: 'singleSelect', options: { choices: [
      ch('selRProduct', 'Product', 'purple'), ch('selRDesign', 'Design', 'pink'), ch('selREng', 'Engineering', 'blue'), ch('selRMkt', 'Marketing', 'orange')] } },
    { id: 'fldTeamEmail', name: 'Email', type: 'email', options: {} },
    { id: 'fldTeamTasks', name: 'Tasks', type: 'link', options: { tableId: 'tblTasks', inverseFieldId: 'fldTaskAssignee', single: false } },
    { id: 'fldTeamProjects', name: 'Projects owned', type: 'link', options: { tableId: 'tblProjects', inverseFieldId: 'fldProjOwner', single: false } },
    { id: 'fldTeamTaskCount', name: 'Task count', type: 'count', options: { linkFieldId: 'fldTeamTasks' } },
    { id: 'fldTeamHours', name: 'Hours assigned', type: 'rollup', options: { linkFieldId: 'fldTeamTasks', fieldId: 'fldTaskEst', fn: 'SUM', format: 'number', precision: 0 } },
    { id: 'fldTeamPhoto', name: 'Photo', type: 'attachment', options: {} },
  ],
};

// ---------- Records ----------
const team = [
  ['Maya Chen', 'selRProduct', 'maya.chen@example.com'],
  ['Diego Alvarez', 'selREng', 'diego.alvarez@example.com'],
  ['Priya Natarajan', 'selRDesign', 'priya.natarajan@example.com'],
  ['Sam Okafor', 'selREng', 'sam.okafor@example.com'],
  ['Lena Fischer', 'selRMkt', 'lena.fischer@example.com'],
  ['Jordan Lee', 'selREng', 'jordan.lee@example.com'],
];
const projects = [
  ['Mobile app 2.0', 'selActive', 0, '2026-11-02', '2027-01-29', 180000, 'Rebuild the mobile app around offline-first task lists and a simpler navigation model.'],
  ['Self-serve onboarding', 'selActive', 2, '2026-11-16', '2026-12-23', 65000, 'Get new workspaces to their first shared project in under ten minutes, without a sales call.'],
  ['Billing migration', 'selRisk', 1, '2026-10-19', '2026-12-18', 120000, 'Move every account to the new billing provider with zero double charges.'],
  ['Spring launch campaign', 'selPlanning', 4, '2027-01-04', '2027-03-12', 90000, 'Launch campaign for Mobile app 2.0: video, landing page, press and partner outreach.'],
  ['Design system v3', 'selShipped', 2, '2026-09-07', '2026-11-13', 40000, 'New tokens, components and documentation shared by web and mobile.'],
];
// name, status, priority, project, assignee, start, due, est, tags, blocked, notes
const tasks = [
  ['Audit current component library', 'selDone', 'selMed', 4, 2, '2026-09-07', '2026-09-18', 24, ['selDesign', 'selResearch']],
  ['Ship new color tokens', 'selDone', 'selHigh', 4, 2, '2026-09-21', '2026-10-09', 32, ['selDesign', 'selEng']],
  ['Document button and form patterns', 'selDone', 'selLow', 4, 5, '2026-10-12', '2026-11-06', 16, ['selDesign']],
  ['Map legacy billing data model', 'selDone', 'selHigh', 2, 1, '2026-10-19', '2026-10-30', 20, ['selEng', 'selResearch']],
  ['Build invoice sync worker', 'selInProg', 'selHigh', 2, 3, '2026-11-02', '2026-12-11', 60, ['selEng'], true, 'Waiting on sandbox keys from the payment provider. Diego is chasing their support team.'],
  ['Dual-run billing for 10% of accounts', 'selPlanned', 'selHigh', 2, 1, '2026-12-07', '2026-12-16', 30, ['selEng', 'selQA']],
  ['Write migration runbook', 'selReview', 'selMed', 2, 1, '2026-11-23', '2026-12-04', 10, ['selEng'], false, 'Draft is in review with support and finance.'],
  ['Customer comms for billing change', 'selPlanned', 'selMed', 2, 4, '2026-12-08', '2026-12-18', 8, ['selMkt']],
  ['Onboarding flow wireframes', 'selDone', 'selHigh', 1, 2, '2026-11-16', '2026-11-24', 18, ['selDesign']],
  ['Usability test with 8 new signups', 'selInProg', 'selHigh', 1, 0, '2026-11-30', '2026-12-09', 14, ['selResearch'], false, 'Five of eight sessions done. Biggest drop-off so far: inviting teammates.'],
  ['Build guided setup checklist', 'selInProg', 'selHigh', 1, 5, '2026-11-25', '2026-12-15', 40, ['selEng']],
  ['Sample data for empty workspaces', 'selPlanned', 'selMed', 1, 3, '2026-12-09', '2026-12-18', 16, ['selEng']],
  ['Welcome email sequence', 'selReview', 'selMed', 1, 4, '2026-11-30', '2026-12-08', 12, ['selMkt']],
  ['Activation metrics dashboard', 'selBacklog', 'selLow', 1, 0, '2026-12-14', '2026-12-22', 10, ['selResearch']],
  ['App 2.0 navigation redesign', 'selDone', 'selHigh', 0, 2, '2026-11-02', '2026-11-20', 36, ['selDesign']],
  ['Offline mode for task lists', 'selInProg', 'selHigh', 0, 3, '2026-11-16', '2026-12-23', 80, ['selEng'], true, 'Sync conflicts on shared lists need a product decision before we continue.'],
  ['Push notification settings', 'selPlanned', 'selMed', 0, 5, '2026-12-14', '2027-01-08', 28, ['selEng']],
  ['Accessibility pass on core screens', 'selPlanned', 'selMed', 0, 2, '2027-01-04', '2027-01-15', 20, ['selDesign', 'selQA']],
  ['Beta release to TestFlight', 'selBacklog', 'selHigh', 0, 1, '2027-01-18', '2027-01-22', 8, ['selEng', 'selQA']],
  ['App store screenshots and copy', 'selBacklog', 'selLow', 0, 4, '2027-01-18', '2027-01-27', 12, ['selMkt', 'selDesign']],
  ['Crash reporting and alerts', 'selReview', 'selMed', 0, 5, '2026-11-23', '2026-12-04', 12, ['selEng']],
  ['Campaign brief and audience', 'selPlanned', 'selHigh', 3, 4, '2027-01-04', '2027-01-15', 16, ['selMkt']],
  ['Launch video storyboard', 'selBacklog', 'selMed', 3, 2, '2027-01-18', '2027-02-05', 24, ['selDesign', 'selMkt']],
  ['Landing page refresh', 'selBacklog', 'selMed', 3, 5, '2027-02-01', '2027-02-19', 30, ['selEng', 'selMkt']],
  ['Press and partner outreach list', 'selBacklog', 'selLow', 3, 0, '2027-02-08', '2027-02-26', 10, ['selMkt']],
  ['Pricing page experiment', 'selBacklog', 'selLow', null, 0, null, null, 6, ['selResearch'], false, 'Not scheduled yet. Needs a decision on which plans to test.'],
];

const pid = i => 'recP' + String(i + 1).padStart(2, '0');
const mid = i => 'recM' + String(i + 1).padStart(2, '0');
const tid = i => 'recT' + String(i + 1).padStart(2, '0');
const stamp = (d, h = 9) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00Z`).toISOString();

const records = [];
const teamRecs = team.map(([name, role, email], i) => ({
  id: mid(i), t: 'tblTeam', n: i + 1, o: i + 1, ct: stamp('2026-09-01', 9 + i), mt: stamp('2026-09-01', 9 + i),
  c: { fldTeamName: name, fldTeamRole: role, fldTeamEmail: email, fldTeamTasks: [], fldTeamProjects: [] },
}));
const projRecs = projects.map(([name, status, owner, start, launch, budget, summary], i) => ({
  id: pid(i), t: 'tblProjects', n: i + 1, o: i + 1, ct: stamp('2026-09-02', 10 + i), mt: stamp('2026-11-30', 10 + i),
  c: { fldProjName: name, fldProjStatus: status, fldProjOwner: [mid(owner)], fldProjStart: start, fldProjLaunch: launch, fldProjBudget: budget, fldProjSummary: summary, fldProjTasks: [] },
}));
projRecs.forEach((p, i) => teamRecs[projects[i][2]].c.fldTeamProjects.push(p.id));

const taskRecs = tasks.map(([name, status, prio, proj, who, start, due, est, tags, blocked, notes], i) => {
  const c = { fldTaskName: name, fldTaskStatus: status, fldTaskPriority: prio, fldTaskEst: est, fldTaskTags: tags };
  if (proj != null) { c.fldTaskProject = [pid(proj)]; projRecs[proj].c.fldProjTasks.push(tid(i)); }
  if (who != null) { c.fldTaskAssignee = [mid(who)]; teamRecs[who].c.fldTeamTasks.push(tid(i)); }
  if (start) c.fldTaskStart = start;
  if (due) c.fldTaskDue = due;
  if (blocked) c.fldTaskBlocked = true;
  if (notes) c.fldTaskNotes = notes;
  const created = start ? new Date(new Date(start + 'T12:00:00Z').getTime() - 6 * 864e5).toISOString().slice(0, 10) : '2026-12-01';
  return { id: tid(i), t: 'tblTasks', n: i + 1, o: i + 1, ct: stamp(created, 14), mt: stamp('2026-12-04', 8 + (i % 9)), c };
});
records.push(...taskRecs, ...projRecs, ...teamRecs);

// ---------- Views ----------
const allTaskFields = T.fields.map(f => f.id);
const showOnly = (fields, keep) => fields.filter(id => !keep.includes(id));
const views = [
  { id: 'viwTasksAll', tableId: 'tblTasks', name: 'All tasks', type: 'grid', order: 1,
    hidden: ['fldTaskIsDone'], widths: { fldTaskName: 280, fldTaskNotes: 260, fldTaskDaysLeft: 110, fldTaskEst: 130, fldTaskBlocked: 100 },
    summaries: { fldTaskEst: 'sum', fldTaskDaysLeft: 'avg', fldTaskBlocked: 'checked' } },
  { id: 'viwTasksByPerson', tableId: 'tblTasks', name: 'By assignee', type: 'grid', order: 2,
    groups: [{ fieldId: 'fldTaskAssignee', dir: 'asc' }], sorts: [{ fieldId: 'fldTaskDue', dir: 'asc' }],
    filters: { conj: 'and', items: [{ fieldId: 'fldTaskStatus', op: 'isNot', value: 'selDone' }] },
    hidden: ['fldTaskIsDone', 'fldTaskNotes', 'fldTaskFiles', 'fldTaskProjStatus', 'fldTaskAssignee'], widths: { fldTaskName: 280 }, summaries: { fldTaskEst: 'sum' } },
  { id: 'viwTasksBoard', tableId: 'tblTasks', name: 'Status board', type: 'kanban', order: 3, kanbanField: 'fldTaskStatus', coverField: 'fldTaskFiles',
    hidden: showOnly(allTaskFields, ['fldTaskName', 'fldTaskAssignee', 'fldTaskDue', 'fldTaskPriority', 'fldTaskTags', 'fldTaskProject']),
    fieldOrder: ['fldTaskProject', 'fldTaskAssignee', 'fldTaskDue', 'fldTaskPriority', 'fldTaskTags'], sorts: [{ fieldId: 'fldTaskDue', dir: 'asc' }] },
  { id: 'viwTasksSchedule', tableId: 'tblTasks', name: 'Schedule', type: 'timeline', order: 4, startField: 'fldTaskStart', endField: 'fldTaskDue',
    groupField: 'fldTaskProject', colorField: 'fldTaskStatus', scale: 'week', sorts: [{ fieldId: 'fldTaskStart', dir: 'asc' }] },
  { id: 'viwTasksCal', tableId: 'tblTasks', name: 'Due dates', type: 'calendar', order: 5, dateField: 'fldTaskDue', colorField: 'fldTaskPriority' },
  { id: 'viwTasksForm', tableId: 'tblTasks', name: 'Request a task', type: 'form', order: 6,
    form: { title: 'Request a task', desc: 'Tell the team what you need. New requests land in the backlog and get triaged every Monday.',
      fields: [{ id: 'fldTaskName', required: true }, { id: 'fldTaskProject' }, { id: 'fldTaskPriority', required: true }, { id: 'fldTaskDue' }, { id: 'fldTaskTags' }, { id: 'fldTaskNotes' }],
      defaults: { fldTaskStatus: 'selBacklog' } } },
  { id: 'viwProjAll', tableId: 'tblProjects', name: 'All projects', type: 'grid', order: 1,
    widths: { fldProjName: 220, fldProjSummary: 300 }, summaries: { fldProjBudget: 'sum', fldProjHours: 'sum', fldProjTaskCount: 'sum' }, colorField: 'fldProjStatus' },
  { id: 'viwProjCards', tableId: 'tblProjects', name: 'Project cards', type: 'gallery', order: 2, coverField: 'fldProjCover', colorField: 'fldProjStatus',
    hidden: ['fldProjTasks', 'fldProjDone', 'fldProjSummary', 'fldProjCover', 'fldProjStart', 'fldProjTaskCount'],
    fieldOrder: ['fldProjStatus', 'fldProjOwner', 'fldProjLaunch', 'fldProjProgress', 'fldProjBudget', 'fldProjHours'] },
  { id: 'viwProjRoadmap', tableId: 'tblProjects', name: 'Roadmap', type: 'timeline', order: 3, startField: 'fldProjStart', endField: 'fldProjLaunch', colorField: 'fldProjStatus', scale: 'month', sorts: [{ fieldId: 'fldProjStart', dir: 'asc' }] },
  { id: 'viwTeamAll', tableId: 'tblTeam', name: 'Team', type: 'grid', order: 1, widths: { fldTeamEmail: 240, fldTeamTasks: 300 }, summaries: { fldTeamHours: 'sum' } },
  { id: 'viwTeamDir', tableId: 'tblTeam', name: 'Directory', type: 'gallery', order: 2, coverField: 'fldTeamPhoto', colorField: 'fldTeamRole',
    hidden: ['fldTeamTasks', 'fldTeamProjects', 'fldTeamPhoto'] },
];

const seed = { meta: { name: 'Product Roadmap', color: 'blue' }, tables: [T, P, M], views, records };
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(seed));
console.log(`wrote ${out}: ${records.length} records, ${views.length} views, ${(JSON.stringify(seed).length / 1024).toFixed(1)} KB`);
