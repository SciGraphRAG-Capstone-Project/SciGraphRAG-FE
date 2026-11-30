import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Form, Input, Modal, Tooltip } from 'antd';
import { CheckOutlined, DownloadOutlined, LinkOutlined } from '@ant-design/icons';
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
  pathRank?: number;
}

export function SaveFindingButton(props: SaveFindingButtonProps) {
  const project = useProject();
  return (
    <SaveResult
      key={`${project.id}:${props.resultReferenceId}:${props.pathRank ?? 'full'}`}
      {...props}
    />
  );
}

function SaveResult({ resultType, resultReferenceId, pathRank }: SaveFindingButtonProps) {
  const project = useProject();
  const client = useQueryClient();
  const { message } = App.useApp();
  const [open, setOpen] = useState(false);
  useEffect(() => () => message.destroy('finding-save'), [message]);
  const save = useCommand(
    (input: SaveFindingInput, key) => findingApi.save(project.id, input, key),
    async (finding) => {
      setOpen(false);
      await client.invalidateQueries({ queryKey: findingKeys.all(project.id) });
      client.setQueryData(findingKeys.detail(project.id, finding.findingId), finding);
      void message.success({ key: 'finding-save', content: 'Finding saved successfully' });
    },
  );
  if (!resultReferenceId || !canResearch(project, 'FINDING_MANAGE')) return null;
  const unavailable = save.error instanceof ApiError && save.error.code === 'RESOURCE_NOT_FOUND';
  return (
    <div className="save-finding-state">
      <Tooltip title={save.isSuccess ? 'Finding saved' : 'Save finding'}>
        <Button
          type="text"
          shape="circle"
          className="path-icon-action"
          aria-label={
            save.isSuccess ? 'Finding saved' : pathRank ? 'Save this path' : 'Save research finding'
          }
          icon={save.isSuccess ? <CheckOutlined /> : <DownloadOutlined />}
          disabled={save.isSuccess}
          onClick={() => setOpen(true)}
        />
      </Tooltip>
      {save.isSuccess && can(project, 'FINDING_VIEW') && (
        <Tooltip title="Open saved finding">
          <Link
            className="finding-open-icon"
            aria-label="Open saved finding"
            to={`/projects/${project.id}/findings/${encodeURIComponent(save.data.findingId)}`}
          >
            <LinkOutlined />
          </Link>
        </Tooltip>
      )}
      {save.isSuccess && !hasSavedSnapshot(save.data.snapshot) && (
        <Alert
          showIcon
          type="warning"
          title="Finding saved, but its snapshot is unavailable"
          description="The record was created. Open it to retry loading the original content."
        />
      )}
      <Modal
        title={pathRank ? `Save path ${pathRank} as a research finding` : 'Save research finding'}
        open={open}
        destroyOnHidden
        footer={null}
        closable={!save.isPending}
        mask={{ closable: !save.isPending }}
        keyboard={!save.isPending}
        onCancel={() => setOpen(false)}
      >
        <p>
          {pathRank
            ? 'Only this path and its original evidence will be saved and shared within this Project.'
            : 'The original result and its evidence will be saved and shared within this Project.'}
        </p>
        <Form
          layout="vertical"
          disabled={save.isPending}
          onFinish={({ title }: { title?: string }) =>
            save.mutate({
              resultType,
              resultReferenceId,
              ...(pathRank ? { pathRank } : {}),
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
