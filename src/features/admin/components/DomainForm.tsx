import { useMutation } from '@tanstack/react-query';
import { Alert, Button, Form, Input, InputNumber, Modal, Select, Space } from 'antd';
import type { Domain } from '@/shared/api/types';
import { flattenDomains } from '@/shared/api/types';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useCommand } from '@/shared/hooks/useCommand';
import { useServerValidation } from '@/shared/hooks/useServerValidation';
import { adminApi } from '../api';
import type { CreateDomainInput } from '../types';

function codeFromName(name: string, domains: Domain[]) {
  const base =
    name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 100)
      .replace(/-$/g, '') || 'domain';
  const used = new Set(flattenDomains(domains).map((item) => item.code.toLowerCase()));
  if (!used.has(base)) return base;
  for (let suffix = 2; ; suffix += 1) {
    const ending = `-${suffix}`;
    const candidate = `${base.slice(0, 100 - ending.length).replace(/-$/g, '')}${ending}`;
    if (!used.has(candidate)) return candidate;
  }
}

export function DomainForm({
  domain,
  domains,
  close,
  saved,
}: {
  domain?: Domain;
  domains: Domain[];
  close: () => void;
  saved: () => Promise<void>;
}) {
  const [form] = Form.useForm<Omit<CreateDomainInput, 'code'>>();
  const create = useCommand(adminApi.createDomain, saved);
  const update = useMutation({
    mutationFn: (input: CreateDomainInput) =>
      adminApi.updateDomain(domain!.id, {
        code: input.code,
        name: input.name,
        parentId: input.parentId,
        description: input.description,
        displayOrder: input.displayOrder,
      }),
    onSuccess: saved,
  });
  const command = domain ? update : create;
  useServerValidation(form, command.error, [
    'name',
    'parentId',
    'description',
    'displayOrder',
    'status',
  ]);
  const excluded = new Set(domain ? flattenDomains([domain]).map((item) => item.id) : []);
  return (
    <Modal
      open
      title={domain ? 'Edit domain' : 'Create research domain'}
      footer={null}
      closable={!command.isPending}
      mask={{ closable: !command.isPending }}
      keyboard={!command.isPending}
      onCancel={close}
    >
      <Form
        form={form}
        layout="vertical"
        disabled={command.isPending}
        initialValues={
          domain
            ? {
                name: domain.name,
                description: domain.description,
                parentId: domain.parentId ?? undefined,
                displayOrder: domain.displayOrder,
              }
            : { status: 'DRAFT', displayOrder: 0 }
        }
        onFinish={(input) =>
          command.mutate({
            ...input,
            code: domain?.code ?? codeFromName(input.name, domains),
            parentId: input.parentId ?? undefined,
          })
        }
      >
        <Form.Item
          name="name"
          label="Domain name"
          rules={[{ required: true, whitespace: true, max: 200 }]}
        >
          <Input maxLength={200} />
        </Form.Item>
        <Form.Item name="parentId" label="Parent domain">
          <Select
            allowClear
            placeholder="No parent (root domain)"
            options={flattenDomains(domains)
              .filter((item) => !excluded.has(item.id))
              .map((item) => ({ value: item.id, label: item.name }))}
          />
        </Form.Item>
        <Form.Item name="description" label="Description" rules={[{ max: 2000 }]}>
          <Input.TextArea rows={3} maxLength={2000} showCount />
        </Form.Item>
        <Form.Item
          name="displayOrder"
          label="Display order"
          extra={
            domain
              ? 'Choose the display order to apply when saving this domain.'
              : 'Lower numbers appear first.'
          }
          rules={[
            { required: true, message: 'Enter the intended display order.' },
            { type: 'integer', min: 0, max: 1000000 },
          ]}
        >
          <InputNumber min={0} max={1000000} precision={0} />
        </Form.Item>
        {!domain && (
          <Form.Item name="status" label="Initial status" rules={[{ required: true }]}>
            <Select
              options={['DRAFT', 'ACTIVE', 'INACTIVE'].map((value) => ({
                value,
                label: value === 'DRAFT' ? 'Draft' : value === 'ACTIVE' ? 'Active' : 'Inactive',
              }))}
            />
          </Form.Item>
        )}
        {!domain && (
          <Alert
            role="note"
            type="info"
            showIcon
            title="Draft domains stay outside the Project domain picker until activated."
          />
        )}
        <MutationFeedback error={command.error} />
        <Space className="form-actions">
          <Button onClick={close}>Cancel</Button>
          <Button type="primary" htmlType="submit" loading={command.isPending}>
            {domain ? 'Save domain' : 'Create domain'}
          </Button>
        </Space>
      </Form>
    </Modal>
  );
}
