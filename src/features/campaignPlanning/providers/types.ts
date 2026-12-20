import { RasterExtent } from '../../../utils/rasterHelper';

export interface HierarchyNodeProperties {
  name: string;
  geographicLevel: string;
  parentIdentifier: string;
  childrenNumber: number;
  locationSubtype?: LocationSubtype;
  hasSites?: boolean;
}

export interface HierarchyNode {
  identifier: string;
  properties: HierarchyNodeProperties;
  children?: HierarchyNode[];
}

export interface InstanceHierarchy {
  identifier: string;
  name: string;
  nodeOrder: string[];
  geoTree: HierarchyNode[];
}

export interface InstanceListItem {
  identifier: string;
  instanceName: string;
  planIdentifier?: string;
  planTitle?: string;
}

export interface TeamMember {
  identifier: string;
  username: string;
  firstName: string;
  lastName: string;
}

export interface Team {
  identifier: string;
  name: string;
  active: boolean;
  members: TeamMember[];
}

export interface LocationMetadata {
  value: number;
  type: string;
  fieldType: string;
  datasetId: string;
}

export interface LocationFeature {
  identifier: string;
  type: 'Feature';
  geometry: GeoJSON.Geometry;
  properties: HierarchyNodeProperties & {
    id: string;
    metadata: LocationMetadata[];
    assigned?: boolean;
    population?: LocationPopulation | string;
  };
  ancestry: string[];
  teams?: LocationTeam[];
  inheritedTeams?: InheritedTeam[];
}

export interface LocationPopulation {
  sum?: number;
  male?: number;
  female?: number;
  Pyramids?: PopulationAgeGroup[];
}

export interface PopulationAgeGroup {
  AgeGroup: string;
  MalePop?: number;
  FemalePop?: number;
  TotalPop?: number;
}

export interface LocationTeam {
  identifier: string;
  name: string;
  // From the server's teams of a location: true = assigned on this location, false = assigned on an ancestor or a
  // descendant (missing on teams added in this session = assigned here)
  selected?: boolean;
  // Set on teams inherited from an ancestor: the name of the location where the team is assigned
  via?: string;
}

// Server InheritedTeamResponse: a team assigned (selected) on an ancestor of the location
export interface InheritedTeam {
  identifier: string;
  name: string;
  viaLocationIdentifier: string;
  viaLocationName: string;
}

// One dataset = one tag (e.g. "asthma-min"), so it gives one value per location
export interface SimulationDataset {
  identifier: string;
  name: string;
  hexColor?: string;
  borderColor?: string;
  lineWidth?: number;
  isUserDataset?: boolean;
  // Fill opacity in % from the Edit dataset popup; kept on this page only, like Simulation's opacity slider
  opacity?: number;
}

// Body of PUT simulation/dataset (Simulation's Edit dataset popup / rename)
export interface DatasetDeleteRequest {
  simulationId: string;
  datasetId: string[];
  datasetType?: 'RASTER';
}

export interface DatasetUpdateRequest {
  simulationId: string;
  datasetId: string;
  name: string;
  hexColor: string;
  lineWidth: number;
  borderColor: string;
  datasetType?: 'RASTER';
  metadata?: Record<string, unknown>;
}

// Value range of a dataset (lowest/highest value, or the part kept by a filter)
export interface ValueRange {
  min: number;
  max: number;
}

// The plan's simulation holds the dataset ids that location-data expects
// Raster layer attached to the simulation (added on the Simulation page, from raster/map-layers)
export interface RasterDataset {
  identifier: string;
  datasetIdentifier?: string;
  name: string;
  colorRamp?: string;
  opacity?: number;
  hidden?: boolean;
  extent?: RasterExtent;
  metadata?: Record<string, unknown>;
}

// Area assigned to the campaign (plan target area), as Campaign Management draws it
export interface TargetArea {
  identifier: string;
  ancestry?: string[];
  geometry: GeoJSON.Geometry;
  properties: {
    name: string;
    numberOfTeams?: number;
  };
}

export interface PlanSimulation {
  identifier: string;
  datasets: SimulationDataset[];
  rasterDatasets?: RasterDataset[];
  targetAreas?: TargetArea[];
}

export interface LocationDataRequest {
  simulationId: string;
  datasetsIds: string[];
  userDatasetIds: string[];
  includeGeometry: boolean;
  parentLocationId: string;
  campaignManagementFeatures: boolean;
  userTagNames: string[];
}

export type SiteGeometry = 'polygon' | 'point';

export type LocationSubtype = 'OUTREACH' | 'STATIC' | 'H2R' | 'MOBILE' | 'SCHOOL' | 'HPV';

export interface SiteType {
  id: string;
  name: string;
  label: string;
  geometry: SiteGeometry;
  subtype: LocationSubtype;
}

export interface Site {
  identifier: string;
  name: string;
  typeId: string;
  subtype?: LocationSubtype;
  geometry: SiteGeometry;
  locations: GeoJSON.Point[];
  boundary?: GeoJSON.Polygon;
  radius?: number;
}

export type SiteTargets = Record<string, number>;

// Server ActionTypeEnum
export type ActionType = 'CREATE' | 'UPDATE' | 'REMOVE' | 'SINGLE' | 'HIERARCHICAL';

// Server CostContainer.CostVariableSource
export type CostVariableSource = 'MANUAL' | 'COMPUTED' | 'CONSTANT';

// Server ActionTemplateConfig.TaskGenerationRecurrence (weeks are 7 days starting Sunday)
export type TaskGenerationRecurrence = 'DAILY' | 'WEEKLY' | 'MONTHLY';

// Server CostContainer.CostVariable; value stays null on a template definition
export interface CostVariable {
  key?: string;
  name?: string;
  label?: string;
  unit?: string;
  source?: CostVariableSource;
  defaultValue?: number;
  value?: number;
}

// Server CostContainer; variables keyed by the formula token (e.g. "a"). The formula gives the unit cost of one
// occurrence. unitCost, calculatedCost (unit cost x recapture limit) and monthlyFactor are set on saved records only.
export interface CostContainer {
  formula?: string;
  variables?: Record<string, CostVariable>;
  unitCost?: number;
  calculatedCost?: number;
  monthlyFactor?: number;
}

// Server ActionTemplateConfig (stored in the template's JSONB column)
export interface ActionTemplateConfig {
  costContainer?: CostContainer;
  // Entity tag that receives the activity's estimated monthly cost (e.g. "s2_activity_cost")
  costTag?: string;
  // Entity tag that receives the number of activities captured for the action (e.g. "s2_activity_count")
  countTag?: string;
  // Entity tag that receives the number captured for a recurring action (e.g. "s2_activity_recurrence_count")
  recurrenceCountTag?: string;
  // true = the task of the current window is created when the activity is submitted; missing = false
  createUponSubmission?: boolean;
  // false = the recapture limit (captures per task) is greyed out and saved as 1; missing = true
  recaptureLimitEnabled?: boolean;
  // true = a task target (tasks per period) is entered and saved separately; missing = false
  taskTargetEnabled?: boolean;
  // Entity tag that receives the task target (e.g. "s4_activity_task_target")
  taskTargetTag?: string;
  // Labels of the two counts per locale, e.g. { en: { recaptureLimit: 'Visits per task', taskTarget: 'Supervisions per month' } }
  countLabels?: Record<string, { recaptureLimit?: string; taskTarget?: string }>;
  // Confirmation text per locale (e.g. { en: '...' }) with placeholders, see ActivityConfirmDialog
  confirmationTemplate?: Record<string, string>;
  recurrence?: TaskGenerationRecurrence;
  // false = the server schedule does not generate tasks for the action (users create them on the device); missing = true
  scheduleGeneration?: boolean;
  // true = a team can be given the CREATE_TASK device permission for the action; missing = false
  allowDeviceCreation?: boolean;
}

// Server ActionTemplateResponse
export interface ActionTemplate {
  identifier: string;
  name?: string;
  actionTemplateConfig?: ActionTemplateConfig;
}

// Body of POST /api/v1/cost-by-location
export interface CostByLocationRequest {
  instanceIdentifier: string;
  locationIdentifier: string;
  actionIdentifier: string;
  costContainer?: CostContainer;
  calculatedValue?: number;
}

// Body of POST /api/v1/action-location-recapture-limit
export interface ActionLocationRecaptureLimitRequest {
  instanceIdentifier: string;
  locationIdentifier: string;
  actionIdentifier: string;
  count: number;
}

// Server CostByLocationResponse
export interface CostByLocationResponse {
  identifier: string;
  instanceIdentifier?: string;
  locationIdentifier?: string;
  actionIdentifier?: string;
  costContainer?: CostContainer;
  calculatedValue?: number;
}

// Body of POST /api/v1/action-location-task-count-target (tasks per period of an activity at a location)
export type ActionLocationTaskCountTargetRequest = ActionLocationRecaptureLimitRequest;

// Server ActionLocationTaskCountTargetResponse
export interface ActionLocationTaskCountTargetResponse {
  identifier: string;
  instanceIdentifier?: string;
  locationIdentifier?: string;
  actionIdentifier?: string;
  count?: number;
}

// Server RecaptureLimitTaskGenerator.Outcome
export type TaskCreationOutcome =
  | 'CREATED'
  | 'WILL_CREATE'
  | 'ALREADY_EXISTS'
  | 'NOT_FOR_TRIGGER'
  | 'NO_TEMPLATE'
  | 'PLAN_NOT_ACTIVE'
  | 'NO_COUNT'
  | 'MISSING'
  | 'FAILED';

// Server ActivityTaskCreationResponse: task creation on submission (POST) or its preview (GET .../preview)
export interface ActivityTaskCreation {
  actionIdentifier: string;
  outcome: TaskCreationOutcome;
  recurrence?: TaskGenerationRecurrence;
  windowStart?: string;
  windowEnd?: string;
  monthlyFactor?: number;
  taskIdentifier?: string;
  createUponSubmission?: boolean;
  scheduleGeneration?: boolean;
  allowDeviceCreation?: boolean;
}

// Server ActionLocationRecaptureLimitResponse
export interface ActionLocationRecaptureLimitResponse {
  identifier: string;
  instanceIdentifier?: string;
  locationIdentifier?: string;
  actionIdentifier?: string;
  count?: number;
  // POST only
  taskCreation?: ActivityTaskCreation;
}

// Subset of the server's ActionResponse used by the right panel's action list
export interface Action {
  identifier: string;
  title: string;
  description?: string;
  type?: ActionType;
  formIdentifier?: string;
  actionTemplate?: ActionTemplate;
}

// Subset of the server's GoalResponse
export interface Goal {
  identifier: string;
  description?: string;
  priority?: string;
  actions?: Action[];
}

// Server PlanConfigTemplate section `activity_level_config`: the levels where an action can be added as an
// activity, keyed by the full action title (a fixed server enum, e.g. "S2 - Linking immunisation services").
// "*" means any level.
export type ActivityLevelConfig = Record<string, string[]>;

// Server PlanConfigTemplate.config, sent whole as `planConfig`. Known sections are typed; others pass through.
export interface PlanConfig {
  activity_level_config?: ActivityLevelConfig;
  [section: string]: unknown;
}

// Subset of the server's PlanResponse; goals carry their actions
export interface Plan {
  identifier: string;
  name?: string;
  title?: string;
  goals?: Goal[];
  // The whole config of the plan's config template, keyed by section; absent when the plan has no template
  planConfig?: PlanConfig;
}
export interface CustomLocationRequest {
  parentLocationIdentifier: string;
  locationSubtype: LocationSubtype;
  name: string;
  boundaryGeographicLevelName: string;
  pointGeographicLevelName: string;
  locationBoundary?: GeoJSON.Polygon;
  points: GeoJSON.Point[];
  tagName?: string;
  planIdentifier: string;
}

export interface CustomLocation {
  identifier: string;
  geometry: GeoJSON.Geometry;
  properties: {
    name: string;
    locationSubtype: LocationSubtype;
    parentIdentifier: string;
  };
}

export type SiteCounts = Record<string, number>;

export interface TagCount {
  tag: string;
  count?: number | null;
  total?: number | null;
}

export interface LocationTagCounts {
  locationId: string;
  tags?: TagCount[];
}

export type TagValues = Record<string, number>;
