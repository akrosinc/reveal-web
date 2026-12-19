import { useTranslation } from 'react-i18next';
import { LocationTeam } from '../../providers/types';
import styles from './AreaPopup.module.css';

interface Props {
  // Teams of the location: assigned here, inherited from an ancestor (via), or assigned on a descendant
  assignedTeams: LocationTeam[];
  canUnassign: boolean;
  isSaving: boolean;
  onUnassign: (teamId: string) => void;
}

const PopupTeams = ({ assignedTeams, canUnassign, isSaving, onUnassign }: Props) => {
  const { t } = useTranslation();

  // Assigned on this location (selected rows, and teams assigned in this session)
  const here = assignedTeams.filter(team => !team.via && team.selected !== false);
  // Assigned on an ancestor: the team covers this location through that assignment
  const inherited = assignedTeams.filter(team => team.via);
  // Unselected rows that are not inherited: the team is assigned on a location below this one
  const below = assignedTeams.filter(
    team => !team.via && team.selected === false && !inherited.some(item => item.identifier === team.identifier)
  );
  const names = (teams: LocationTeam[]) => teams.map(team => team.name).join(', ');

  return (
    <>
      <div className={styles.row}>
        <span className={styles.rowLabel}>{t('campaignPlanning.team')}</span>
        <span className={styles.rowValue}>{here.length ? names(here) : t('campaignPlanning.unassigned')}</span>
      </div>
      {inherited.map(team => (
        <div key={`via-${team.identifier}`} className={styles.row}>
          <span className={styles.rowLabel}>{t('campaignPlanning.teamVia', { name: team.via })}</span>
          <span className={styles.rowValue}>{team.name}</span>
        </div>
      ))}
      {below.length > 0 && (
        <div className={styles.row}>
          <span className={styles.rowLabel}>{t('campaignPlanning.teamsBelow')}</span>
          <span className={styles.rowValue}>{names(below)}</span>
        </div>
      )}
      {canUnassign &&
        here.map(team => (
          <div key={team.identifier} className={styles.row}>
            <span className={styles.rowLabel}>{team.name}</span>
            <button
              type="button"
              id={`campaign-planning-unassign-${team.identifier}`}
              className={styles.unassignButton}
              disabled={isSaving}
              onClick={() => onUnassign(team.identifier)}
            >
              {t('campaignPlanning.unassign')}
            </button>
          </div>
        ))}
    </>
  );
};

export default PopupTeams;
