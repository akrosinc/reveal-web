import { useTranslation } from 'react-i18next';
import { LocationTeam, Team } from '../../providers/types';
import styles from './AreaPopup.module.css';

interface Props {
  teams: Team[];
  assignedTeams: LocationTeam[];
  canAssign: boolean;
  isSaving: boolean;
  onToggleTeam: (team: Team, isAssigned: boolean) => void;
}

const PopupTeams = ({ teams, assignedTeams, canAssign, isSaving, onToggleTeam }: Props) => {
  const { t } = useTranslation();
  const assignedIds = assignedTeams.map(team => team.identifier);

  return (
    <>
      <div className={styles.row}>
        <span className={styles.rowLabel}>{t('campaignPlanning.team')}</span>
        <span className={styles.rowValue}>
          {assignedTeams.length ? assignedTeams.map(team => team.name).join(', ') : t('campaignPlanning.unassigned')}
        </span>
      </div>
      {canAssign &&
        teams.map(team => {
          const isAssigned = assignedIds.includes(team.identifier);
          return (
            <div key={team.identifier} className={styles.row}>
              <span className={styles.rowLabel}>{team.name}</span>
              <button
                type="button"
                id={`campaign-planning-team-${team.identifier}`}
                className={isAssigned ? styles.unassignButton : styles.assignButton}
                disabled={isSaving}
                onClick={() => onToggleTeam(team, isAssigned)}
              >
                {isAssigned ? t('campaignPlanning.unassign') : t('campaignPlanning.assign')}
              </button>
            </div>
          );
        })}
    </>
  );
};

export default PopupTeams;
