import { useTranslation } from 'react-i18next';
import { LocationTeam } from '../../providers/types';
import styles from './AreaPopup.module.css';

interface Props {
  assignedTeams: LocationTeam[];
  canUnassign: boolean;
  isSaving: boolean;
  onUnassign: (teamId: string) => void;
}

const PopupTeams = ({ assignedTeams, canUnassign, isSaving, onUnassign }: Props) => {
  const { t } = useTranslation();

  return (
    <>
      <div className={styles.row}>
        <span className={styles.rowLabel}>{t('campaignPlanning.team')}</span>
        <span className={styles.rowValue}>
          {assignedTeams.length ? assignedTeams.map(team => team.name).join(', ') : t('campaignPlanning.unassigned')}
        </span>
      </div>
      {canUnassign &&
        assignedTeams.map(team => (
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
