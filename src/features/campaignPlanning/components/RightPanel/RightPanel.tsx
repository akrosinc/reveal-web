import { memo, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BsChevronUp, BsPlusCircle } from 'react-icons/bs';
import { toast } from 'react-toastify';
import { getRecaptureLimitsByInstanceAndLocation } from '../../api';
import {
  getSiteTargetTag,
  SITE_BOUNDARY_LEVEL,
  SITE_GEOGRAPHIC_LEVEL,
  SITE_TYPES,
  TAG_SCHOOLS,
  TAG_USER_POPULATION,
  TAG_ZONES
} from '../../constants';
import { useTagCounts } from '../../hooks/useTagCounts';
import {
  Action,
  ActivityLevelConfig,
  HierarchyNode,
  LocationFeature,
  Site,
  SiteGeometry,
  TagValues
} from '../../providers/types';
import { getPopulationTotal } from '../../utils/population';
import { getAllowedActions } from '../../utils/activityLevels';
import { getAddableTypeIds, getSiteGroups } from '../../utils/sites';
import { formatTagValue, toSitesAdded, toSiteTargets } from '../../utils/tagCounts';
import ActivityTab from './ActivityTab';
import AddActionModal from './AddActionModal';
import ActivitySummary from './ActivitySummary';
import DemographicsTab from './DemographicsTab';
import Field from './Field';
import PopulationModal from './PopulationModal';
import SiteGroupModal from './SiteGroupModal';
import SitesTab from './SitesTab';
import UserPopulationField from './UserPopulationField';
import ZonesSchoolsModal, { ZonesSchoolsCounts } from './ZonesSchoolsModal';
import styles from './RightPanel.module.css';

type Tab = 'sites' | 'activity' | 'demographics';

const TABS: Tab[] = ['sites', 'activity', 'demographics'];

const NO_VALUES: TagValues = {};

interface Props {
  node: HierarchyNode;
  instanceId?: string;
  areaTagValues?: TagValues;
  // Activity cost and count values of the area, summed over the sites below it
  areaActivityValues?: TagValues;
  areaPopulation?: LocationFeature['properties']['population'];
  isCollapsed: boolean;
  onCollapsedChange: (isCollapsed: boolean) => void;
  sites: Site[];
  // The site picked in the tree; activities are captured against it
  activeSite?: Site;
  actions: Action[];
  // Levels where each action can be added (plan config template); without it actions are site only
  activityLevelConfig?: ActivityLevelConfig;
  onAddSite: (geometry: SiteGeometry, typeIds: string[]) => void;
  onEditSite: (site: Site) => void;
  onDeleteSite: (identifier: string) => Promise<void>;
}

const RightPanel = ({
  node,
  instanceId,
  areaTagValues,
  areaActivityValues,
  areaPopulation,
  isCollapsed,
  onCollapsedChange: setIsCollapsed,
  sites,
  activeSite,
  onAddSite,
  actions,
  activityLevelConfig,
  onEditSite,
  onDeleteSite
}: Props) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<Tab>('sites');
  const [isAddActionOpen, setIsAddActionOpen] = useState(false);
  const [isPopulationOpen, setIsPopulationOpen] = useState(false);
  const [openSiteGeometry, setOpenSiteGeometry] = useState<SiteGeometry>();
  const [isZonesSchoolsOpen, setIsZonesSchoolsOpen] = useState(false);
  // Activities the user has added per area, from the add-action modal
  const [activitiesByArea, setActivitiesByArea] = useState<Record<string, Action[]>>({});
  // The subject of the activities is the site picked in the tree, else the selected area
  const activitySiteId = activeSite?.identifier;
  const activityLocationId = activitySiteId ?? node.identifier;
  const activityLevel = activeSite ? SITE_BOUNDARY_LEVEL : node.properties.geographicLevel ?? '';
  // Only the actions the plan config allows at this level can be added
  const allowedActions = useMemo(
    () => getAllowedActions(actions, activityLevel, activityLevelConfig),
    [actions, activityLevel, activityLevelConfig]
  );
  const activities = activitiesByArea[activityLocationId] || [];
  const addActivity = (action: Action) => {
    setActivitiesByArea(current => {
      const existing = current[activityLocationId] ?? [];
      if (existing.some(item => item.identifier === action.identifier)) return current;
      return { ...current, [activityLocationId]: [...existing, action] };
    });
  };
  // Picking a site in the tree opens its activities
  useEffect(() => {
    if (activitySiteId) setActiveTab('activity');
  }, [activitySiteId]);

  // On entry, surface the activities already captured for this instance+location so they render
  // (ActivityTab only shows activities present in this list). Saved actions are resolved from the
  // instance's actions, and merged with any the user has added in this session.
  const areaId = activityLocationId;
  useEffect(() => {
    if (!instanceId || !areaId || !actions.length) return;
    let isCurrent = true;
    getRecaptureLimitsByInstanceAndLocation(instanceId, areaId)
      .then(limits => {
        if (!isCurrent) return;
        const savedActions = limits
          .map(limit => actions.find(action => action.identifier === limit.actionIdentifier))
          .filter((action): action is Action => !!action);
        if (!savedActions.length) return;
        setActivitiesByArea(current => {
          const existing = current[areaId] ?? [];
          const existingIds = new Set(existing.map(item => item.identifier));
          const merged = [...existing, ...savedActions.filter(action => !existingIds.has(action.identifier))];
          return { ...current, [areaId]: merged };
        });
      })
      .catch(err => isCurrent && toast.error(String(err)));
    return () => {
      isCurrent = false;
    };
  }, [instanceId, areaId, actions]);
  const { name, geographicLevel } = node.properties;
  const isCatchment = geographicLevel?.toLowerCase() === SITE_GEOGRAPHIC_LEVEL;
  const { values, save } = useTagCounts(node.identifier, isCatchment, instanceId);
  const tagValues = (isCatchment ? values : areaTagValues) ?? NO_VALUES;
  const canEditCounts = isCatchment && !!values;
  const zonesSchools = { zones: tagValues[TAG_ZONES] ?? 0, schools: tagValues[TAG_SCHOOLS] ?? 0 };
  const saveZonesSchools = (counts: ZonesSchoolsCounts) => {
    const tags = [
      { tag: TAG_ZONES, count: counts.zones },
      { tag: TAG_SCHOOLS, count: counts.schools }
    ].filter(item => item.count !== (tagValues[item.tag] ?? 0));
    return tags.length ? save(tags) : Promise.resolve();
  };
  const saveSiteTarget = (typeId: string, target: number) => {
    const type = SITE_TYPES.find(item => item.id === typeId);
    return type ? save([{ tag: getSiteTargetTag(type.subtype), count: target }]) : Promise.resolve();
  };
  const siteGroups = useMemo(
    () => getSiteGroups(sites, toSiteTargets(tagValues), isCatchment ? undefined : toSitesAdded(tagValues)),
    [sites, tagValues, isCatchment]
  );
  const openSiteGroup = siteGroups.find(group => group.geometry === openSiteGeometry);

  return (
    // Collapsed (design state 4): only the header stays, the rail and panel body fold away
    <div className={isCollapsed ? `${styles.panel} ${styles.collapsed}` : styles.panel}>
      <div className={styles.header}>
        <div className={styles.name}>{activeSite?.name ?? name}</div>
        {!isCollapsed && (
          <button
            type="button"
            id="campaign-planning-hide-details-button"
            className={styles.collapseButton}
            title={t('campaignPlanning.hideDetails')}
            aria-label={t('campaignPlanning.hideDetails')}
            onClick={() => setIsCollapsed(true)}
          >
            <BsChevronUp />
          </button>
        )}
      </div>
      <div className={styles.type}>{activeSite ? SITE_BOUNDARY_LEVEL : geographicLevel}</div>
      <Field
        label={t('campaignPlanning.mohPopulation')}
        value={formatTagValue(getPopulationTotal(areaPopulation))}
        onClick={() => setIsPopulationOpen(true)}
      />
      <UserPopulationField
        key={node.identifier}
        value={tagValues[TAG_USER_POPULATION]}
        canEdit={canEditCounts}
        className={isCollapsed ? styles.fieldDivider : undefined}
        onSave={count => save([{ tag: TAG_USER_POPULATION, count }])}
      />
      {isCollapsed ? (
        <button
          type="button"
          id="campaign-planning-show-details-button"
          className={styles.strip}
          title={t('campaignPlanning.showDetails')}
          aria-label={t('campaignPlanning.showDetails')}
          onClick={() => setIsCollapsed(false)}
        >
          ⌄
        </button>
      ) : (
        <>
          <div className={styles.pills}>
            <div className={styles.pillGroup}>
              {TABS.filter(tab => !(activeSite && tab === 'sites')).map(tab => (
                <button
                  key={tab}
                  id={`campaign-planning-${tab}-tab`}
                  type="button"
                  className={tab === activeTab ? `${styles.pill} ${styles.pillActive}` : styles.pill}
                  onClick={() => setActiveTab(tab)}
                >
                  {t(`campaignPlanning.${tab}Tab`)}
                </button>
              ))}
            </div>
            {allowedActions.length > 0 && activeTab === 'activity' && (
              <button
                type="button"
                id="campaign-planning-add-action-button"
                className={styles.addAction}
                title={t('campaignPlanning.addAction')}
                aria-label={t('campaignPlanning.addAction')}
                onClick={() => setIsAddActionOpen(true)}
              >
                <BsPlusCircle />
              </button>
            )}
          </div>
          {activeTab === 'sites' && (
            <SitesTab
              siteGroups={siteGroups}
              zonesSchools={zonesSchools}
              onEditZonesSchools={() => setIsZonesSchoolsOpen(true)}
              onOpenGroup={group => setOpenSiteGeometry(group.geometry)}
              isCatchment={isCatchment}
              canEditCounts={canEditCounts}
            />
          )}
          {activeTab === 'activity' && (
            <ActivityTab
              key={activityLocationId}
              activities={activities}
              instanceId={instanceId}
              locationId={activityLocationId}
              renderSummary={ownTotal => (
                <ActivitySummary
                  actions={actions}
                  isSite={!!activeSite}
                  siteTotal={ownTotal}
                  values={areaActivityValues}
                />
              )}
            />
          )}
          {activeTab === 'demographics' && <DemographicsTab />}
        </>
      )}

      {isAddActionOpen && (
        <AddActionModal
          name={activeSite?.name ?? name}
          actions={allowedActions}
          addedIds={activities.map(activity => activity.identifier)}
          onAdd={addActivity}
          onClose={() => setIsAddActionOpen(false)}
        />
      )}
      {isZonesSchoolsOpen && (
        <ZonesSchoolsModal
          name={name}
          counts={zonesSchools}
          onSave={saveZonesSchools}
          onClose={() => setIsZonesSchoolsOpen(false)}
        />
      )}
      {openSiteGroup && (
        <SiteGroupModal
          group={openSiteGroup}
          name={name}
          onTargetChange={saveSiteTarget}
          canEditTargets={canEditCounts}
          canAddSites={isCatchment}
          onAddSite={() => {
            setOpenSiteGeometry(undefined);
            onAddSite(openSiteGroup.geometry, getAddableTypeIds(openSiteGroup));
          }}
          onEditSite={identifier => {
            const site = sites.find(item => item.identifier === identifier);
            setOpenSiteGeometry(undefined);
            if (site) onEditSite(site);
          }}
          onDeleteSite={onDeleteSite}
          onClose={() => setOpenSiteGeometry(undefined)}
        />
      )}
    </div>
  );
};

export default memo(RightPanel);
