import api from '../../../api/axios';
import { PageableModel } from '../../../api/providers';
import {
  ActionLocationRecaptureLimitRequest,
  ActionLocationRecaptureLimitResponse,
  ActionLocationTaskCountTargetRequest,
  ActionLocationTaskCountTargetResponse,
  ActivityTaskCreation,
  CostByLocationRequest,
  CostByLocationResponse,
  CustomLocation,
  CustomLocationRequest,
  DatasetDeleteRequest,
  DatasetUpdateRequest,
  InstanceHierarchy,
  InstanceListItem,
  LocationDataRequest,
  LocationFeature,
  Plan,
  LocationTagCounts,
  PlanSimulation,
  TagCount,
  Team
} from '../providers/types';

export const getInstances = async (): Promise<PageableModel<InstanceListItem>> => {
  const data = await api
    .get<PageableModel<InstanceListItem>>('instance?page=0&size=1000')
    .then(response => response.data);
  return data;
};

export const getInstanceHierarchy = async (instanceId: string): Promise<InstanceHierarchy> => {
  const data = await api
    .get<InstanceHierarchy>(`instance/filtered-hierarchy?instanceIdentifier=${instanceId}`)
    .then(response => response.data);
  return data;
};

export const getInstanceTeams = async (instanceId: string): Promise<Team[]> => {
  const data = await api
    .get<Team[]>(`organization/instance-members?instanceIdentifier=${instanceId}`)
    .then(response => response.data);
  return data;
};

// The plan's simulation lists the datasets attached to it (the ones the Simulation page loads by default)
export const getPlanSimulation = async (planId: string): Promise<PlanSimulation> => {
  const data = await api.get<PlanSimulation>(`simulation/${planId}`).then(response => response.data);
  return data;
};

// Locations under the parent with their dataset values in properties.metadata
export const getLocationData = async (request: LocationDataRequest): Promise<LocationFeature[]> => {
  const data = await api
    .post<LocationFeature[]>('simulation/dataset/location-data', request)
    .then(response => response.data);
  return data;
};

// Saves a dataset's name, colours and line width to the simulation (same call as Simulation's Edit dataset popup)
export const updateSimulationDataset = async (request: DatasetUpdateRequest): Promise<PlanSimulation> => {
  const data = await api.put<PlanSimulation>('simulation/dataset', request).then(response => response.data);
  return data;
};

export const deleteSimulationDataset = async (request: DatasetDeleteRequest): Promise<void> => {
  await api.delete('simulation/dataset', { data: request });
};

export const getTeamLocations = async (teamId: string, planId: string): Promise<string[]> => {
  const data = await api.get<string[]>(`plan/${planId}/assigned-locations/${teamId}`).then(response => response.data);
  return data;
};

// locationActions (optional): location id to the action ids the team is assigned for there; the server then limits the
// team's tasks at that location to those actions (no list means all actions)
export const assignLocationsToTeam = async (
  teamId: string,
  locationIds: string[],
  planId: string,
  locationActions?: Record<string, string[]>
): Promise<void> => {
  await api.post(`plan/assignLocationsToTeam/${planId}`, {
    organizationIdentifier: teamId,
    locationIdentifiers: locationIds,
    ...(locationActions ? { locationActions } : {})
  });
};

// The plan with its goals and their actions (PlanResponse); the right panel lists these actions
export const getPlan = async (planId: string): Promise<Plan> => {
  const data = await api.get<Plan>(`plan/${planId}`).then(response => response.data);
  return data;
};

// Saves the computed cost for an action at a location (cost_by_location)
export const saveCostByLocation = async (request: CostByLocationRequest): Promise<void> => {
  await api.post('cost-by-location', request);
};

// Saves the recapture limit count for an activity at a location (action_location_recapture_limit). The response
// tells whether the task was created on submission (taskCreation).
export const saveActionLocationRecaptureLimit = async (
  request: ActionLocationRecaptureLimitRequest
): Promise<ActionLocationRecaptureLimitResponse> => {
  const data = await api
    .post<ActionLocationRecaptureLimitResponse>('action-location-recapture-limit', request)
    .then(response => response.data);
  return data;
};

// Saves the task target (tasks per period) of an activity at a location (action_location_task_count_target)
export const saveTaskCountTarget = async (request: ActionLocationTaskCountTargetRequest): Promise<void> => {
  await api.post('action-location-task-count-target', request);
};

// Task targets saved for a location within an instance
export const getTaskCountTargetsByInstanceAndLocation = async (
  instanceId: string,
  locationId: string
): Promise<ActionLocationTaskCountTargetResponse[]> => {
  const data = await api
    .get<ActionLocationTaskCountTargetResponse[]>(
      `action-location-task-count-target?instanceIdentifier=${instanceId}&locationIdentifier=${locationId}`
    )
    .then(response => response.data);
  return data;
};

// Read-only: what a submission at the location would do for each activity (task created now, one already in the
// window, or nothing on submission), used by the confirmation dialog before Submit
export const previewActivityTaskCreation = async (
  locationId: string,
  actionIds: string[]
): Promise<ActivityTaskCreation[]> => {
  const params = new URLSearchParams({ locationIdentifier: locationId });
  actionIds.forEach(id => params.append('actionIdentifier', id));
  const data = await api
    .get<ActivityTaskCreation[]>(`action-location-recapture-limit/preview?${params.toString()}`)
    .then(response => response.data);
  return data;
};

// Costs saved for a location within an instance (cost_by_location)
export const getCostsByInstanceAndLocation = async (
  instanceId: string,
  locationId: string
): Promise<CostByLocationResponse[]> => {
  const data = await api
    .get<CostByLocationResponse[]>(
      `cost-by-location?instanceIdentifier=${instanceId}&locationIdentifier=${locationId}`
    )
    .then(response => response.data);
  return data;
};

const getInstanceConfig = (instanceId?: string) => (instanceId ? { headers: { 'X-Instance-ID': instanceId } } : {});

export const getCustomLocations = async (parentLocationId: string, instanceId?: string): Promise<CustomLocation[]> => {
  const data = await api
    .get<CustomLocation[]>(
      `instance-custom-location?parentLocationId=${parentLocationId}`,
      getInstanceConfig(instanceId)
    )
    .then(response => response.data);
  return data;
};

export const createCustomLocation = async (
  request: CustomLocationRequest,
  instanceId?: string
): Promise<CustomLocation[]> => {
  const data = await api
    .post<CustomLocation[]>('instance-custom-location', request, getInstanceConfig(instanceId))
    .then(response => response.data);
  return data;
};

export const updateCustomLocation = async (
  identifier: string,
  request: CustomLocationRequest,
  instanceId?: string
): Promise<CustomLocation[]> => {
  const data = await api
    .put<CustomLocation[]>(`instance-custom-location/${identifier}`, request, getInstanceConfig(instanceId))
    .then(response => response.data);
  return data;
};

export const deleteCustomLocation = async (
  identifier: string,
  tagName?: string,
  instanceId?: string
): Promise<void> => {
  await api.delete(`instance-custom-location/${identifier}`, {
    ...getInstanceConfig(instanceId),
    params: { tagName }
  });
};

export const getTagCounts = async (
  locationId: string,
  tags: string[],
  instanceId?: string
): Promise<LocationTagCounts> => {
  const data = await api
    .post<LocationTagCounts>(
      'instance-custom-location/entitytag/getcounts',
      { locationId, tags },
      getInstanceConfig(instanceId)
    )
    .then(response => response.data);
  return data;
};

// Recapture limits saved for a location within an instance (action_location_recapture_limit)
export const getRecaptureLimitsByInstanceAndLocation = async (
  instanceId: string,
  locationId: string
): Promise<ActionLocationRecaptureLimitResponse[]> => {
  const data = await api
    .get<ActionLocationRecaptureLimitResponse[]>(
      `action-location-recapture-limit?instanceIdentifier=${instanceId}&locationIdentifier=${locationId}`
    )
    .then(response => response.data);
  return data;
};

export const setTagCount = async (locationId: string, { tag, count }: TagCount, instanceId?: string): Promise<void> => {
  await api.post(
    'instance-custom-location/entity-tag-counts',
    { locationId, tag, count },
    getInstanceConfig(instanceId)
  );
};
