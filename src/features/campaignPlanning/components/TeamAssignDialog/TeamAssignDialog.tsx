import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Select, { MultiValue } from 'react-select';
import { toast } from 'react-toastify';
import { assignLocationsToTeam, getTeamLocations } from '../../api';
import { Action, Team } from '../../providers/types';
import DeckModal from '../DeckModal';
import styles from './TeamAssignDialog.module.css';

interface Option {
  value: string;
  label: string;
}

interface Props {
  planId: string;
  locationId: string;
  subtitle: string;
  teams: Team[];
  // The actions the team can be assigned for at this location (those that can exist at its level or below)
  actions: Action[];
  onDone: (teamIds: string[]) => void;
  onClose: () => void;
}

const TeamAssignDialog = ({ planId, locationId, subtitle, teams, actions, onDone, onClose }: Props) => {
  const { t } = useTranslation();
  const [teamLocations, setTeamLocations] = useState<Record<string, string[]>>();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedActionIds, setSelectedActionIds] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const actionOptions = useMemo<Option[]>(
    () => actions.map(action => ({ value: action.identifier, label: action.title })),
    [actions]
  );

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
      selectedIds.map(teamId =>
        assignLocationsToTeam(teamId, [...(teamLocations?.[teamId] ?? []), locationId], planId, {
          [locationId]: selectedActionIds
        })
      )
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
      <div className={styles.actionsField}>
        <label className={styles.fieldLabel} htmlFor="campaign-planning-team-actions-input">
          {t('campaignPlanning.assignActions')}
        </label>
        <Select<Option, true>
          id="campaign-planning-team-actions"
          inputId="campaign-planning-team-actions-input"
          className="custom-react-select-container"
          classNamePrefix="custom-react-select"
          menuPosition="fixed"
          styles={{ menu: base => ({ ...base, zIndex: 3000 }) }}
          isMulti
          isDisabled={!actionOptions.length}
          options={actionOptions}
          value={actionOptions.filter(option => selectedActionIds.includes(option.value))}
          placeholder={t('campaignPlanning.assignActionsPlaceholder')}
          noOptionsMessage={() => t('campaignPlanning.noAssignableActions')}
          onChange={(options: MultiValue<Option>) => setSelectedActionIds(options.map(option => option.value))}
        />
        {!actionOptions.length && <div className={styles.hint}>{t('campaignPlanning.noAssignableActions')}</div>}
      </div>
      <div className={styles.actions}>
        <button type="button" id="campaign-planning-team-cancel" className={styles.cancel} onClick={onClose}>
          {t('buttons.cancel')}
        </button>
        <button
          type="button"
          id="campaign-planning-team-save"
          className={styles.assign}
          disabled={!selectedIds.length || !selectedActionIds.length || isSaving}
          onClick={save}
        >
          {t('campaignPlanning.assign')}
        </button>
      </div>
    </DeckModal>
  );
};

export default TeamAssignDialog;
