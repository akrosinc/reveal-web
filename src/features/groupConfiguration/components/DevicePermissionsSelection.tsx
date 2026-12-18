import React, { useEffect, useMemo, useState } from 'react';
import { Card, Form } from 'react-bootstrap';
import Select, { MultiValue } from 'react-select';
import { getDevicePermissionActions } from '../api';

interface Option {
  value: string;
  label: string;
}

interface Props {
  // Action titles the team may create tasks for on the device (permission CREATE_TASK)
  createTaskActions: string[];
  onCreateTaskActionsChange: (actions: string[]) => void;
  disabled?: boolean;
}

// Device permissions of a team. One permission exists today, CREATE_TASK, with the actions it applies to.
const DevicePermissionsSelection: React.FC<Props> = ({ createTaskActions, onCreateTaskActionsChange, disabled }) => {
  const [actionTitles, setActionTitles] = useState<string[]>([]);

  useEffect(() => {
    getDevicePermissionActions()
      // only actions whose template allows creating tasks on the device are offered
      .then(actions => setActionTitles(actions.filter(action => action.allowDeviceCreation).map(action => action.title)))
      .catch(() => setActionTitles([]));
  }, []);

  // Only the actions of the plans of this instance are offered. Titles already saved stay in the list so they can be
  // seen and removed, even if the plan no longer has them.
  const options = useMemo<Option[]>(
    () => Array.from(new Set([...actionTitles, ...createTaskActions])).map(title => ({ value: title, label: title })),
    [actionTitles, createTaskActions]
  );

  return (
    <Card className="h-100">
      <Card.Header className="fw-semibold">Device permissions</Card.Header>
      <Card.Body>
        <Form.Group>
          <Form.Label htmlFor="device-permission-create-task-input">Create tasks on the device for</Form.Label>
          <Select<Option, true>
            id="device-permission-create-task"
            inputId="device-permission-create-task-input"
            className="custom-react-select-container"
            classNamePrefix="custom-react-select"
            isMulti
            isDisabled={disabled}
            options={options}
            value={options.filter(option => createTaskActions.includes(option.value))}
            placeholder="No action selected"
            onChange={(selected: MultiValue<Option>) => onCreateTaskActionsChange(selected.map(option => option.value))}
          />
          <Form.Text muted>
            Members of this team can create tasks of the selected actions at their assigned locations. The team must also
            be assigned with the action selected.
          </Form.Text>
        </Form.Group>
      </Card.Body>
    </Card>
  );
};

export default DevicePermissionsSelection;
