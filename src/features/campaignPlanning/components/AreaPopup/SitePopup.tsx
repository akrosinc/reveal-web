import { useTranslation } from 'react-i18next';
import { BsGeoAltFill, BsPentagonFill, BsX } from 'react-icons/bs';
import { CAMPAIGN_PLANNING_ASSIGN_TO_TEAM } from '../../../../constants';
import { useAuthorization } from '../../../../hooks/useAuthorization';
import { LocationTeam, Site, Team } from '../../providers/types';
import { getSiteTypeName } from '../../utils/sites';
import styles from './AreaPopup.module.css';
import PopupTeams from './PopupTeams';

interface Props {
  site: Site;
  assignedTeams: LocationTeam[];
  teams: Team[];
  isSavingTeam: boolean;
  onToggleTeam: (team: Team, isAssigned: boolean) => void;
  onClose: () => void;
}

const SitePopup = ({ site, assignedTeams, teams, isSavingTeam, onToggleTeam, onClose }: Props) => {
  const { t } = useTranslation();
  const canAssignTeam = useAuthorization([CAMPAIGN_PLANNING_ASSIGN_TO_TEAM]);
  const Icon = site.geometry === 'polygon' ? BsPentagonFill : BsGeoAltFill;

  return (
    <div className={styles.card}>
      <div className={styles.header}>
        <Icon className={styles.pin} />
        <div className={styles.titles}>
          <div className={styles.name}>{site.name}</div>
          <div className={styles.level}>{getSiteTypeName(site.typeId)}</div>
        </div>
        <button
          type="button"
          id="campaign-planning-site-popup-close"
          className={styles.close}
          aria-label={t('campaignPlanning.closeSiteInfo')}
          onClick={onClose}
        >
          <BsX />
        </button>
      </div>

      <PopupTeams
        teams={teams}
        assignedTeams={assignedTeams}
        canAssign={canAssignTeam}
        isSaving={isSavingTeam}
        onToggleTeam={onToggleTeam}
      />
    </div>
  );
};

export default SitePopup;
