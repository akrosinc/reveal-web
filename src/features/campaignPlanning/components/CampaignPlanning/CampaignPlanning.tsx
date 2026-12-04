import { AllGeoJSON, pointOnFeature } from '@turf/turf';
import { Map } from 'mapbox-gl';
import { CSSProperties, useCallback, useEffect, useMemo, useState } from 'react';
import { Spinner } from 'react-bootstrap';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { CAMPAIGN_PLANNING_INSTANCE_SELECTION } from '../../../../constants';
import { useAuthorization } from '../../../../hooks/useAuthorization';
import { useAppSelector } from '../../../../store/hooks';
import {
  assignLocationsToTeam,
  createCustomLocation,
  deleteCustomLocation,
  deleteSimulationDataset,
  getCustomLocations,
  getInstanceHierarchy,
  getInstances,
  getInstanceTeams,
  getLocation,
  getLocationData,
  getPlanSimulation,
  getTeamLocations,
  updateCustomLocation,
  updateSimulationDataset
} from '../../api';
import { getSiteAddedTag, MAP_STYLE_DARK, MAP_STYLE_LIGHT, SITE_GEOGRAPHIC_LEVEL, AREA_TAGS } from '../../constants';
import {
  HierarchyNode,
  InstanceListItem,
  LocationFeature,
  LocationTeam,
  PlanSimulation,
  RasterDataset,
  SimulationDataset,
  Site,
  SiteGeometry,
  Team,
  ValueRange
} from '../../providers/types';
import { getValueBounds } from '../../utils/datasets';
import { findPath, removeCustomLocations } from '../../utils/hierarchyTree';
import { splitRasterDatasets } from '../../utils/rasters';
import {
  getSiteAnchor,
  getSiteSubtype,
  removeSiteLocations,
  toCustomLocationRequest,
  toSites
} from '../../utils/sites';
import { getTagValues } from '../../utils/tableValues';
import AddDatasetDialog from '../AddDatasetDialog';
import AddRasterDialog from '../AddRasterDialog';
import AreaPopup from '../AreaPopup';
import SitePopup from '../AreaPopup/SitePopup';
import BottomTable from '../BottomTable';
import CampaignMap from '../CampaignMap';
import LeftPanel from '../LeftPanel';
import MapLegend from '../MapLegend';
import MapTools from '../MapTools';
import RightPanel from '../RightPanel';
import SiteWizard from '../SiteWizard';
import TopBar from '../TopBar';
import styles from './CampaignPlanning.module.css';

// Height the bottom table takes (incl. gap), so the left card stops above it instead of overlapping
const TABLE_SPACE = { none: '0px', bar: '55px', sheet: '274px' };

const CampaignPlanning = () => {
  const { t } = useTranslation();
  const contextInstanceId = useAppSelector(state => state.instanceContext.selectedInstance?.identifier);
  const contextPlanId = useAppSelector(state => state.instanceContext.instancePlan?.identifier);
  const canSelectInstance = useAuthorization([CAMPAIGN_PLANNING_INSTANCE_SELECTION]);
  const [instances, setInstances] = useState<InstanceListItem[]>([]);
  const [viewedInstance, setViewedInstance] = useState<InstanceListItem>();
  const instanceId = viewedInstance ? viewedInstance.identifier : contextInstanceId;
  const planId = viewedInstance ? viewedInstance.planIdentifier : contextPlanId;
  const [hierarchy, setHierarchy] = useState<HierarchyNode[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedNode, setSelectedNode] = useState<HierarchyNode>();
  const [simulation, setSimulation] = useState<PlanSimulation>();
  const [locations, setLocations] = useState<LocationFeature[]>([]);
  // Start as loading when the request will fire, so the first render shows skeletons instead of "No locations found"
  const [loading, setLoading] = useState({
    hierarchy: !!instanceId,
    teams: !!instanceId,
    simulation: !!planId,
    locations: false
  });
  const [isDetailsCollapsed, setIsDetailsCollapsed] = useState(false);
  const [isTableOpen, setIsTableOpen] = useState(false);
  const [mapStyle, setMapStyle] = useState(MAP_STYLE_LIGHT);
  const isDarkMode = useAppSelector(state => state.darkMode.value);
  const appliedMapStyle = isDarkMode && mapStyle === MAP_STYLE_LIGHT ? MAP_STYLE_DARK : mapStyle;
  const [isAddDatasetOpen, setIsAddDatasetOpen] = useState(false);
  const [isAddRasterOpen, setIsAddRasterOpen] = useState(false);
  const selectedPath = useMemo(
    () => (selectedNode ? findPath(hierarchy, selectedNode.identifier) : []),
    [hierarchy, selectedNode]
  );
  // Table lists the selected area's children; a lowest-level area has none, so it lists the area itself (like the map)
  const tableRows = useMemo(() => {
    const node = selectedPath[selectedPath.length - 1];
    if (!node) return [];
    return node.children?.length ? node.children : [node];
  }, [selectedPath]);
  const setIsLoading = useCallback(
    (key: keyof typeof loading, value: boolean) => setLoading(current => ({ ...current, [key]: value })),
    []
  );
  const tableSpace = selectedNode ? TABLE_SPACE[isTableOpen ? 'sheet' : 'bar'] : TABLE_SPACE.none;

  useEffect(() => setViewedInstance(undefined), [contextInstanceId]);

  useEffect(() => {
    setInstances([]);
    if (!canSelectInstance) return;
    let isCurrent = true;
    getInstances()
      .then(res => isCurrent && setInstances(res.content ?? []))
      .catch(err => isCurrent && toast.error(err));
    return () => {
      isCurrent = false;
    };
  }, [canSelectInstance]);

  const selectInstance = useCallback(
    (id: string) => setViewedInstance(instances.find(instance => instance.identifier === id)),
    [instances]
  );

  // Each request below ignores its response once the instance / plan / area has changed (isCurrent), so a slow answer
  // for the previous one can't overwrite the new data; the previous data is cleared right away instead of shown.
  useEffect(() => {
    // The previous instance's areas, teams and selected area don't belong to a newly switched one
    setSelectedNode(undefined);
    setHierarchy([]);
    setTeams([]);
    if (!instanceId) return;
    let isCurrent = true;
    setIsLoading('hierarchy', true);
    getInstanceHierarchy(instanceId)
      .then(res => isCurrent && setHierarchy(removeCustomLocations(res.geoTree ?? [])))
      .catch(err => isCurrent && toast.error(err))
      .finally(() => isCurrent && setIsLoading('hierarchy', false));
    setIsLoading('teams', true);
    getInstanceTeams(instanceId)
      .then(res => isCurrent && setTeams(res))
      .catch(err => isCurrent && toast.error(err))
      .finally(() => isCurrent && setIsLoading('teams', false));
    return () => {
      isCurrent = false;
    };
  }, [instanceId, setIsLoading]);

  useEffect(() => {
    setSimulation(undefined);
    if (!planId) return;
    let isCurrent = true;
    setIsLoading('simulation', true);
    getPlanSimulation(planId)
      .then(res => isCurrent && setSimulation(splitRasterDatasets(res)))
      .catch(err => isCurrent && toast.error(err))
      .finally(() => isCurrent && setIsLoading('simulation', false));
    return () => {
      isCurrent = false;
    };
  }, [planId, setIsLoading]);

  const datasets = useMemo(() => simulation?.datasets ?? [], [simulation]);
  const simulationId = simulation?.identifier;
  // An added dataset joins the list, so the areas reload with its values too
  const addDataset = useCallback(
    (dataset: SimulationDataset) =>
      setSimulation(current => current && { ...current, datasets: [...current.datasets, dataset] }),
    []
  );
  // Rename / colour panel changes. Saved to the simulation like on Simulation (PUT simulation/dataset); a user dataset
  // (added without "Save to Simulation") only changes on this page. Opacity isn't part of the request, as on Simulation.
  const saveDataset = useCallback(
    (edited: SimulationDataset) => {
      const replace = () =>
        setSimulation(
          current =>
            current && {
              ...current,
              datasets: current.datasets.map(dataset => (dataset.identifier === edited.identifier ? edited : dataset))
            }
        );
      if (edited.isUserDataset || !simulationId) {
        replace();
        return;
      }
      updateSimulationDataset({
        simulationId,
        datasetId: edited.identifier,
        name: edited.name,
        hexColor: edited.hexColor ?? '',
        lineWidth: edited.lineWidth ?? 1,
        borderColor: edited.borderColor ?? '#000000',
        metadata: {}
      })
        .then(replace)
        .catch(err => toast.error(err));
    },
    [simulationId]
  );
  // location-data only needs the dataset ids, so editing a dataset's name or colours doesn't reload the areas
  const datasetIdsKey = useMemo(
    () =>
      JSON.stringify({
        datasetsIds: datasets.filter(dataset => !dataset.isUserDataset).map(dataset => dataset.identifier),
        userDatasetIds: datasets.filter(dataset => dataset.isUserDataset).map(dataset => dataset.identifier)
      }),
    [datasets]
  );
  const rasterDatasets = useMemo(() => simulation?.rasterDatasets ?? [], [simulation]);
  const targetAreas = useMemo(() => simulation?.targetAreas ?? [], [simulation]);
  // Campaign Management's "Toggle assigned": shows or hides the assigned areas layer (on by default there too)
  const [showAssigned, setShowAssigned] = useState(true);
  const [hiddenDatasetIds, setHiddenDatasetIds] = useState<string[]>([]);
  const toggleDatasetVisibility = useCallback(
    (datasetId: string) =>
      setHiddenDatasetIds(current =>
        current.includes(datasetId) ? current.filter(id => id !== datasetId) : [...current, datasetId]
      ),
    []
  );
  const setAllDatasetsHidden = useCallback(
    (isHidden: boolean) => setHiddenDatasetIds(isHidden ? datasets.map(dataset => dataset.identifier) : []),
    [datasets]
  );
  const [hiddenRasterIds, setHiddenRasterIds] = useState<string[]>([]);
  const toggleRasterVisibility = useCallback(
    (rasterId: string) =>
      setHiddenRasterIds(current =>
        current.includes(rasterId) ? current.filter(id => id !== rasterId) : [...current, rasterId]
      ),
    []
  );
  // location-data also returns the clicked area itself; the map shows only its children unless it has none
  const mapLocations = useMemo(() => {
    const children = locations.filter(location => location.identifier !== selectedNode?.identifier);
    return children.length ? children : locations;
  }, [locations, selectedNode]);

  const [map, setMap] = useState<Map>();
  const [sitesByArea, setSitesByArea] = useState<Record<string, Site[]>>({});
  const [siteWizard, setSiteWizard] = useState<{ geometry: SiteGeometry; site?: Site; typeIds?: string[] }>();
  const selectedId = selectedNode?.identifier;
  const areaSites = useMemo(() => (selectedId ? sitesByArea[selectedId] ?? [] : []), [sitesByArea, selectedId]);
  const treeSites = useMemo(
    () => (selectedId && sitesByArea[selectedId] ? { [selectedId]: sitesByArea[selectedId] } : {}),
    [sitesByArea, selectedId]
  );
  const mapSites = useMemo(
    () => areaSites.filter(site => site.identifier !== siteWizard?.site?.identifier),
    [areaSites, siteWizard]
  );
  const catchment = useMemo(
    () => locations.find(location => location.identifier === selectedId)?.geometry,
    [locations, selectedId]
  );
  const snapGeometries = useMemo(
    () => [
      ...locations.filter(location => location.geometry).map(location => location.geometry),
      ...areaSites.flatMap(site => (site.boundary && site.geometry === 'polygon' ? [site.boundary] : []))
    ],
    [locations, areaSites]
  );
  const isSiteArea = selectedNode?.properties.geographicLevel?.toLowerCase() === SITE_GEOGRAPHIC_LEVEL;
  const hasAreaSites = !!selectedId && !!sitesByArea[selectedId];
  const [sitesRequest, setSitesRequest] = useState(0);

  useEffect(() => setSitesByArea({}), [instanceId]);

  useEffect(() => {
    if (!selectedId || !isSiteArea || hasAreaSites) return;
    let isCurrent = true;
    getCustomLocations(selectedId, instanceId)
      .then(res => isCurrent && setSitesByArea(current => ({ ...current, [selectedId]: toSites(res) })))
      .catch(err => isCurrent && toast.error(err));
    return () => {
      isCurrent = false;
    };
  }, [selectedId, isSiteArea, hasAreaSites, instanceId, sitesRequest]);

  const saveSite = useCallback(
    (site: Site) => {
      if (!selectedId) return Promise.resolve();
      const isExisting = !!site.identifier;
      const request = toCustomLocationRequest(site, planId, selectedId);
      return (
        isExisting
          ? updateCustomLocation(site.identifier, request, instanceId)
          : createCustomLocation(request, instanceId)
      )
        .then(res => {
          const [saved = site] = toSites(res);
          setSitesByArea(current => {
            const sites = current[selectedId];
            if (!sites) return current;
            return {
              ...current,
              [selectedId]: isExisting
                ? sites.map(item => (item.identifier === saved.identifier ? saved : item))
                : [...sites, saved]
            };
          });
          setSitesRequest(current => current + 1);
          setSiteWizard(undefined);
          toast.success(
            t(isExisting ? 'campaignPlanning.siteUpdated' : 'campaignPlanning.siteAdded', { name: saved.name })
          );
        })
        .catch(err => {
          toast.error(err);
          throw err;
        });
    },
    [selectedId, instanceId, t]
  );
  const deleteSite = useCallback(
    (identifier: string) => {
      const site = areaSites.find(item => item.identifier === identifier);
      const tagName = site && getSiteAddedTag(getSiteSubtype(site.typeId, site.subtype));
      return deleteCustomLocation(identifier, tagName, instanceId)
        .then(() => {
          setSitesByArea(current =>
            selectedId && current[selectedId]
              ? { ...current, [selectedId]: current[selectedId].filter(item => item.identifier !== identifier) }
              : current
          );
          toast.success(t('campaignPlanning.siteDeleted', { name: site?.name }));
        })
        .catch(err => {
          toast.error(err);
          throw err;
        });
    },
    [selectedId, instanceId, areaSites, t]
  );
  const closeSiteWizard = useCallback(() => setSiteWizard(undefined), []);
  const openAddSite = useCallback(
    (geometry: SiteGeometry, typeIds: string[]) => setSiteWizard({ geometry, typeIds }),
    []
  );
  const openEditSite = useCallback((site: Site) => setSiteWizard({ geometry: site.geometry, site }), []);

  useEffect(() => setSiteWizard(undefined), [selectedId]);
  const [openArea, setOpenArea] = useState<{ id: string; lngLat: [number, number] }>();
  const [openSite, setOpenSite] = useState<{ areaId: string; id: string; lngLat: [number, number] }>();
  const [isSavingTeam, setIsSavingTeam] = useState(false);
  const [shownTeamId, setShownTeamId] = useState<string>();
  const [teamPlaces, setTeamPlaces] = useState<LocationFeature[]>([]);
  const [pendingPlace, setPendingPlace] = useState<LocationFeature>();
  const [locationTeams, setLocationTeams] = useState<Record<string, LocationTeam[]>>({});
  const openLocation = useMemo(
    () => (openArea ? mapLocations.find(location => location.identifier === openArea.id) : undefined),
    [openArea, mapLocations]
  );
  const selectedSite = useMemo(
    () =>
      openSite && openSite.areaId === selectedId ? areaSites.find(site => site.identifier === openSite.id) : undefined,
    [openSite, selectedId, areaSites]
  );
  const openAreaPopup = useCallback(
    (id: string, lngLat: [number, number]) => {
      if (siteWizard) return;
      setOpenSite(undefined);
      setOpenArea({ id, lngLat });
    },
    [siteWizard]
  );
  const openSitePopup = useCallback(
    (id: string, lngLat: [number, number]) => {
      if (siteWizard || !selectedId) return;
      setOpenArea(undefined);
      setOpenSite({ areaId: selectedId, id, lngLat });
    },
    [siteWizard, selectedId]
  );
  const selectTreeSite = useCallback(
    (node: HierarchyNode, site: Site) => {
      if (siteWizard) return;
      if (node.identifier !== selectedId) setSelectedNode(node);
      setOpenArea(undefined);
      setOpenSite({ areaId: node.identifier, id: site.identifier, lngLat: getSiteAnchor(site) });
    },
    [siteWizard, selectedId]
  );
  const closePopup = useCallback(() => {
    setOpenArea(undefined);
    setOpenSite(undefined);
  }, []);

  useEffect(() => {
    setOpenArea(undefined);
  }, [selectedNode]);

  useEffect(() => {
    if (!siteWizard) return;
    setOpenArea(undefined);
    setOpenSite(undefined);
  }, [siteWizard]);

  const reloadTargetAreas = useCallback(() => {
    if (!planId) return;
    getPlanSimulation(planId)
      .then(res => setSimulation(current => current && { ...current, targetAreas: res.targetAreas }))
      .catch(err => toast.error(err));
  }, [planId]);

  const toggleTeam = useCallback(
    (locationId: string, team: Team, isAssigned: boolean) => {
      if (!planId) return;
      setIsSavingTeam(true);
      getTeamLocations(team.identifier, planId)
        .then(teamLocations => {
          const others = teamLocations.filter(id => id !== locationId);
          return assignLocationsToTeam(team.identifier, isAssigned ? others : [...others, locationId], planId);
        })
        .then(() => {
          setLocationTeams(current => {
            const others = (current[locationId] ?? []).filter(item => item.identifier !== team.identifier);
            return { ...current, [locationId]: isAssigned ? others : [...others, team] };
          });
          reloadTargetAreas();
        })
        .catch(err => toast.error(err))
        .finally(() => setIsSavingTeam(false));
    },
    [planId, reloadTargetAreas]
  );

  const toggleShownTeam = useCallback(
    (team: Team) => setShownTeamId(current => (current === team.identifier ? undefined : team.identifier)),
    []
  );

  useEffect(() => setShownTeamId(undefined), [teams]);

  useEffect(() => {
    setTeamPlaces([]);
    setPendingPlace(undefined);
    if (!shownTeamId || !planId) return;
    let isCurrent = true;
    getTeamLocations(shownTeamId, planId)
      .then(ids => {
        if (isCurrent && !ids.length) toast.info(t('campaignPlanning.teamHasNoPlaces'));
        return Promise.all(ids.map(getLocation));
      })
      .then(places => {
        if (!isCurrent) return;
        setTeamPlaces(places);
        setPendingPlace(places[0]);
      })
      .catch(err => isCurrent && toast.error(err));
    return () => {
      isCurrent = false;
    };
  }, [shownTeamId, planId, t]);

  const openTeamPlace = useCallback(
    (placeId: string) => setPendingPlace(teamPlaces.find(place => place.identifier === placeId)),
    [teamPlaces]
  );

  useEffect(() => {
    if (!pendingPlace || siteWizard) return;
    const { identifier, properties } = pendingPlace;
    const isSite = !!properties.locationSubtype;
    const areaPath = findPath(hierarchy, identifier);
    const parentId = isSite ? properties.parentIdentifier : areaPath[areaPath.length - 2]?.identifier;
    const parent = parentId ? findPath(hierarchy, parentId).pop() : undefined;
    if (!parent) {
      setPendingPlace(undefined);
      return;
    }
    if (parent.identifier !== selectedId) {
      setSelectedNode(parent);
      return;
    }
    if (!isSite && !mapLocations.some(location => location.identifier === identifier)) return;
    const lngLat = pointOnFeature(pendingPlace.geometry as AllGeoJSON).geometry.coordinates as [number, number];
    setOpenArea(isSite ? undefined : { id: identifier, lngLat });
    setOpenSite(isSite ? { areaId: parent.identifier, id: identifier, lngLat } : undefined);
    setPendingPlace(undefined);
  }, [pendingPlace, siteWizard, hierarchy, selectedId, mapLocations]);

  // Lowest/highest value of each dataset among the areas on the map: the dataset filter's slider limits
  const valueBounds = useMemo(() => getValueBounds(mapLocations), [mapLocations]);

  // Dataset filters that are switched on (Simulation's Filter switch); no range yet = the full range.
  // New areas have new values, so the location-data effect below resets the ranges when it loads other areas.
  const [datasetFilters, setDatasetFilters] = useState<Record<string, ValueRange | undefined>>({});
  const toggleDatasetFilter = useCallback(
    (datasetId: string) =>
      setDatasetFilters(current => {
        const next = { ...current };
        if (datasetId in next) delete next[datasetId];
        else next[datasetId] = undefined;
        return next;
      }),
    []
  );
  const changeDatasetFilter = useCallback(
    (datasetId: string, range: ValueRange) => setDatasetFilters(current => ({ ...current, [datasetId]: range })),
    []
  );
  // Only filters narrowed by the user hide areas on the map
  const mapFilters = useMemo(
    () =>
      Object.fromEntries(Object.entries(datasetFilters).filter((entry): entry is [string, ValueRange] => !!entry[1])),
    [datasetFilters]
  );

  const deleteDataset = useCallback(
    async (dataset: SimulationDataset) => {
      if (!dataset.isUserDataset && simulationId) {
        await deleteSimulationDataset({ simulationId, datasetId: [dataset.identifier] }).catch(err => {
          toast.error(err);
          throw err;
        });
      }
      const datasetId = dataset.identifier;
      setSimulation(
        current => current && { ...current, datasets: current.datasets.filter(item => item.identifier !== datasetId) }
      );
      setHiddenDatasetIds(current => current.filter(id => id !== datasetId));
      setDatasetFilters(current => Object.fromEntries(Object.entries(current).filter(([id]) => id !== datasetId)));
    },
    [simulationId]
  );

  const deleteRasterDataset = useCallback(
    async (raster: RasterDataset) => {
      if (!simulationId) return;
      await deleteSimulationDataset({ simulationId, datasetId: [raster.identifier], datasetType: 'RASTER' }).catch(
        err => {
          toast.error(err);
          throw err;
        }
      );
      setSimulation(
        current =>
          current && {
            ...current,
            rasterDatasets: current.rasterDatasets?.filter(item => item.identifier !== raster.identifier)
          }
      );
      setHiddenRasterIds(current => current.filter(id => id !== raster.identifier));
    },
    [simulationId]
  );

  const saveRasterDataset = useCallback(
    async (
      raster: RasterDataset,
      colorRamp: string,
      opacity?: number,
      name?: string,
      metadata?: Record<string, unknown>
    ) => {
      if (!simulationId) return;
      const finalName = name?.trim() || raster.name;
      await updateSimulationDataset({
        simulationId,
        datasetId: raster.identifier,
        name: finalName,
        hexColor: colorRamp,
        lineWidth: 0,
        borderColor: '#000000',
        datasetType: 'RASTER',
        metadata
      }).catch(err => {
        toast.error(err);
        throw err;
      });
      setSimulation(
        current =>
          current && {
            ...current,
            rasterDatasets: current.rasterDatasets?.map(item =>
              item.identifier === raster.identifier
                ? {
                    ...item,
                    name: finalName,
                    colorRamp,
                    opacity: opacity ?? item.opacity,
                    metadata: metadata ?? item.metadata
                  }
                : item
            )
          }
      );
    },
    [simulationId]
  );

  const reloadRasterDatasets = useCallback(() => {
    if (!planId) return;
    getPlanSimulation(planId)
      .then(res =>
        setSimulation(current => current && { ...current, rasterDatasets: splitRasterDatasets(res).rasterDatasets })
      )
      .catch(err => toast.error(err));
  }, [planId]);

  // Children of the selected area with their geometry and the attached datasets' values, for the map and the table
  useEffect(() => {
    setLocations([]);
    // Filters that are on start again from the full range of the new areas (as on Simulation)
    setDatasetFilters(current => Object.fromEntries(Object.keys(current).map(id => [id, undefined])));
    if (!selectedNode || !simulationId) return;
    // Ignore a slower response for an area that is no longer selected
    let isCurrent = true;
    setIsLoading('locations', true);
    getLocationData({
      simulationId,
      ...JSON.parse(datasetIdsKey),
      includeGeometry: true,
      parentLocationId: selectedNode.identifier,
      campaignManagementFeatures: true,
      userTagNames: AREA_TAGS
    })
      .then(res => {
        if (!isCurrent) return;
        setLocationTeams(Object.fromEntries(res.map(location => [location.identifier, location.teams ?? []])));
        setLocations(removeSiteLocations(res));
      })
      .catch(err => isCurrent && toast.error(err))
      .finally(() => isCurrent && setIsLoading('locations', false));
    return () => {
      isCurrent = false;
      setIsLoading('locations', false);
    };
  }, [selectedNode, simulationId, datasetIdsKey, setIsLoading]);

  const areaTagValues = useMemo(() => {
    const area = locations.find(location => location.identifier === selectedNode?.identifier);
    return area ? getTagValues(area.properties.metadata) : undefined;
  }, [locations, selectedNode]);

  // Stable handlers, so the memoised panels don't re-render when unrelated state changes
  const openAddDataset = useCallback(() => setIsAddDatasetOpen(true), []);
  const closeAddDataset = useCallback(() => setIsAddDatasetOpen(false), []);
  const openAddRaster = useCallback(() => setIsAddRasterOpen(true), []);
  const closeAddRaster = useCallback(() => setIsAddRasterOpen(false), []);
  const toggleTable = useCallback(() => setIsTableOpen(open => !open), []);

  return (
    <div className={styles.deck} style={{ '--table-space': tableSpace } as CSSProperties}>
      <CampaignMap
        mapStyle={appliedMapStyle}
        locations={mapLocations}
        datasets={datasets}
        filters={mapFilters}
        targetAreas={targetAreas}
        showAssigned={showAssigned}
        hiddenDatasetIds={hiddenDatasetIds}
        rasterDatasets={rasterDatasets}
        hiddenRasterIds={hiddenRasterIds}
        sites={mapSites}
        selectedSiteId={selectedSite?.identifier}
        teamPlaces={teamPlaces}
        onTeamPlaceClick={openTeamPlace}
        onLoad={setMap}
        onAreaClick={openAreaPopup}
        onSiteClick={openSitePopup}
        onPopupClose={closePopup}
        popup={
          openArea && openLocation
            ? {
                lngLat: openArea.lngLat,
                content: (
                  <AreaPopup
                    location={openLocation}
                    assignedTeams={locationTeams[openLocation.identifier] ?? []}
                    datasets={datasets}
                    isAssigned={!!openLocation.properties.assigned}
                    teams={teams}
                    isSavingTeam={isSavingTeam}
                    onToggleTeam={(team, isAssigned) => toggleTeam(openLocation.identifier, team, isAssigned)}
                    onClose={closePopup}
                  />
                )
              }
            : openSite && selectedSite
            ? {
                lngLat: openSite.lngLat,
                content: (
                  <SitePopup
                    site={selectedSite}
                    assignedTeams={locationTeams[selectedSite.identifier] ?? []}
                    teams={teams}
                    isSavingTeam={isSavingTeam}
                    onToggleTeam={(team, isAssigned) => toggleTeam(selectedSite.identifier, team, isAssigned)}
                    onClose={closePopup}
                  />
                )
              }
            : undefined
        }
      />
      <TopBar path={selectedPath} />
      {loading.locations && (
        <div className={styles.mapLoading} role="status">
          <Spinner animation="border" size="sm" />
          {t('campaignPlanning.loadingLocations')}
        </div>
      )}
      {instanceId || instances.length ? (
        <LeftPanel
          instances={instances}
          instanceId={instanceId}
          onInstanceSelect={selectInstance}
          hierarchy={hierarchy}
          datasets={datasets}
          rasterDatasets={rasterDatasets}
          valueBounds={valueBounds}
          datasetFilters={datasetFilters}
          onDatasetFilterToggle={toggleDatasetFilter}
          onDatasetFilterChange={changeDatasetFilter}
          simulationId={simulationId}
          onAddDataset={openAddDataset}
          onDatasetSave={saveDataset}
          hiddenDatasetIds={hiddenDatasetIds}
          onDatasetVisibilityToggle={toggleDatasetVisibility}
          onAllDatasetsVisibilityChange={setAllDatasetsHidden}
          onDatasetDelete={deleteDataset}
          onAddRaster={openAddRaster}
          hiddenRasterIds={hiddenRasterIds}
          onRasterVisibilityToggle={toggleRasterVisibility}
          onRasterDatasetSave={saveRasterDataset}
          onRasterDatasetDelete={deleteRasterDataset}
          teams={teams}
          shownTeamId={shownTeamId}
          onTeamClick={toggleShownTeam}
          isHierarchyLoading={loading.hierarchy}
          isDatasetsLoading={loading.simulation}
          isTeamsLoading={loading.teams}
          selectedId={selectedNode?.identifier}
          sitesByArea={treeSites}
          selectedSiteId={selectedSite?.identifier}
          onSelect={setSelectedNode}
          onSiteSelect={selectTreeSite}
        />
      ) : (
        <div className={styles.notice}>{t('campaignPlanning.selectInstance')}</div>
      )}
      {selectedNode && (
        <>
          <RightPanel
            node={selectedNode}
            instanceId={instanceId}
            areaTagValues={areaTagValues}
            isCollapsed={isDetailsCollapsed}
            onCollapsedChange={setIsDetailsCollapsed}
            sites={areaSites}
            onAddSite={openAddSite}
            onEditSite={openEditSite}
            onDeleteSite={deleteSite}
          />
          <BottomTable
            rows={tableRows}
            locations={locations}
            datasets={datasets}
            isLoading={loading.locations}
            isOpen={isTableOpen}
            isNarrow={isDetailsCollapsed}
            onToggle={toggleTable}
            onSelect={setSelectedNode}
          />
        </>
      )}
      {selectedNode && map && siteWizard && (
        <SiteWizard
          key={siteWizard.site?.identifier ?? siteWizard.geometry}
          map={map}
          geometry={siteWizard.geometry}
          site={siteWizard.site}
          typeIds={siteWizard.typeIds}
          areaName={selectedNode.properties.name}
          catchment={catchment}
          snapGeometries={snapGeometries}
          onSave={saveSite}
          onClose={closeSiteWizard}
        />
      )}
      <MapLegend
        datasets={datasets}
        rasterDatasets={rasterDatasets}
        showAssigned={showAssigned}
        onShowAssignedChange={setShowAssigned}
      />
      <MapTools mapStyle={mapStyle} onMapStyleChange={setMapStyle} />
      {isAddDatasetOpen && simulationId && (
        <AddDatasetDialog
          simulationId={simulationId}
          instanceId={instanceId}
          parentLocationId={selectedNode?.identifier ?? hierarchy[0]?.identifier}
          datasets={datasets}
          onClose={closeAddDataset}
          onAdded={addDataset}
        />
      )}
      {isAddRasterOpen && simulationId && (
        <AddRasterDialog
          simulationId={simulationId}
          parentLocationId={selectedNode?.identifier ?? hierarchy[0]?.identifier}
          existingRasterIds={rasterDatasets.flatMap(raster => [raster.identifier, raster.datasetIdentifier ?? ''])}
          onClose={closeAddRaster}
          onAdded={reloadRasterDatasets}
        />
      )}
    </div>
  );
};

export default CampaignPlanning;
