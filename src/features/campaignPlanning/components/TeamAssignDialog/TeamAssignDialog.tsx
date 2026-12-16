import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { assignLocationsToTeam, getTeamLocations } from '../../api';
import { Team } from '../../providers/types';
import DeckModal from '../DeckModal';
import styles from './TeamAssignDialog.module.css';

interface Props {
  planId: string;
  locationId: string;
  subtitle: string;
  teams: Team[];
  onDone: (teamIds: string[]) => void;
  onClose: () => void;
}

const TeamAssignDialog = ({ planId, locationId, subtitle, teams, onDone, onClose }: Props) => {
  const { t } = useTranslation();
  const [teamLocations, setTeamLocations] = useState<Record<string, string[]>>();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    Promise.all(teams.map(team => getTeamLocations(team.identifier, planId)))
      .then(results => {
        if (isCurrent)
          setTeamLocations(Object.fromEntries(teams.map((team, index) => [team.identifier, results[index]])));
      })
      .catch(err => isCurrent && toast.error(err));
    return () => {
      isCurrent = false;
    };
  }, [teams, planId]);

  const toggleTeam = (teamId: string) =>
    setSelectedIds(current => (current.includes(teamId) ? current.filter(id => id !== teamId) : [...current, teamId]));

  const save = () => {
    setIsSaving(true);
    Promise.all(
      selectedIds.map(teamId => assignLocationsToTeam(teamId, [...(teamLocations?.[teamId] ?? []), locationId], planId))
    )
      .then(() => {
        onDone(selectedIds);
        onClose();
      })
      .catch(err => {
        toast.error(err);
        setIsSaving(false);
      });
  };

  return (
    <DeckModal title={t('campaignPlanning.selectTeam')} subtitle={subtitle} onClose={onClose}>
      {!teamLocations ? (
        <div className={styles.loading}>{t('campaignPlanning.loadingTeams')}</div>
      ) : (
        <div className={styles.list}>
          {teams.map(team => {
            const isAssigned = teamLocations[team.identifier]?.includes(locationId);
            const isSelected = selectedIds.includes(team.identifier);
            return (
              <button
                key={team.identifier}
                type="button"
                aria-pressed={isSelected}
                className={isSelected ? `${styles.team} ${styles.selected}` : styles.team}
                disabled={isAssigned}
                onClick={() => toggleTeam(team.identifier)}
              >
                <span className={styles.teamName}>{team.name}</span>
                <span className={styles.teamMeta}>
                  {t('campaignPlanning.teamMembersCount', { count: team.members.length })}
                  {isAssigned && <span className={styles.badge}>{t('campaignPlanning.assigned')}</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className={styles.actions}>
        <button type="button" id="campaign-planning-team-cancel" className={styles.cancel} onClick={onClose}>
          {t('buttons.cancel')}
        </button>
        <button
          type="button"
          id="campaign-planning-team-save"
          className={styles.assign}
          disabled={!selectedIds.length || isSaving}
          onClick={save}
        >
          {t('campaignPlanning.assign')}
        </button>
      </div>
    </DeckModal>
  );
};

export default TeamAssignDialog;
