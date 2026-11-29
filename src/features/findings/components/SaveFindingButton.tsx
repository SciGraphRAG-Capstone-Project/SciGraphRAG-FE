import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Form, Input, Modal } from 'antd';
import { useProject } from '@/entities/project';
import { can, canResearch } from '@/entities/project/types';
import { ApiError } from '@/shared/api/client';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useCommand } from '@/shared/hooks/useCommand';
import { findingApi, findingKeys } from '../api';
import type { FindingResultType, SaveFindingInput } from '../types';
import { hasSavedSnapshot } from '../snapshot';

interface SaveFindingButtonProps {
  resultType: FindingResultType;
  resultReferenceId: string;
}

export function SaveFindingButton(props: SaveFindingButtonProps) {
  const project = useProject();
  return <SaveResult key={`${project.id}:${props.resultReferenceId}`} {...props} />;
}

function SaveResult({ resultType, resultReferenceId }: SaveFindingButtonProps) {
  const project = useProject();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const save = useCommand(
    (input: SaveFindingInput, key) => findingApi.save(project.id, input, key),
    async (finding) => {
      setOpen(false);
      await client.invalidateQueries({ queryKey: findingKeys.all(project.id) });
      client.setQueryData(findingKeys.detail(project.id, finding.findingId), finding);
    },
  );
  if (!resultReferenceId || !canResearch(project, 'FINDING_MANAGE')) return null;
  if (save.isSuccess)
    return (
      <div role="status">
        {hasSavedSnapshot(save.data.snapshot) ? (
          <p>Finding saved.</p>
        ) : (
          <Alert
            showIcon
            type="warning"
            title="Finding saved, but its snapshot is unavailable"
            description="The record was created. Open it to retry loading the original content."
          />
        )}
        {can(project, 'FINDING_VIEW') && (
          <Link to={`/projects/${project.id}/findings/${encodeURIComponent(save.data.findingId)}`}>
            Open saved finding
          </Link>
        )}
      </div>
    );
  const unavailable = save.error instanceof ApiError && save.error.code === 'RESOURCE_NOT_FOUND';
  return (
    <div className="save-finding-state">
      <Button onClick={() => setOpen(true)}>Save research finding</Button>
      <Modal
        title="Save research finding"
        open={open}
        destroyOnHidden
        footer={null}
        closable={!save.isPending}
        mask={{ closable: !save.isPending }}
        keyboard={!save.isPending}
        onCancel={() => setOpen(false)}
      >
        <p>The original result and its evidence will be saved and shared within this Project.</p>
        <Form
          layout="vertical"
          disabled={save.isPending}
          onFinish={({ title }: { title?: string }) =>
            save.mutate({
              resultType,
              resultReferenceId,
              ...(title?.trim() ? { title: title.trim() } : {}),
            })
          }
        >
          <Form.Item label="Finding title (optional)" name="title" rules={[{ max: 300 }]}>
            <Input maxLength={300} />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={save.isPending} disabled={unavailable}>
            Save finding
          </Button>
        </Form>
        {unavailable ? (
          <Alert
            role="alert"
            type="warning"
            title="This research result is no longer available to save"
            description="Run the research again against the active graph, then save the new result."
          />
        ) : (
          <MutationFeedback error={save.error} />
        )}
      </Modal>
    </div>
  );
}
