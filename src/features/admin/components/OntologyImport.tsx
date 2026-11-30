import { useState } from 'react';
import { Alert, Button, Modal, Space, Table } from 'antd';
import { MutationFeedback } from '@/shared/components/MutationFeedback';
import { useCommand } from '@/shared/hooks/useCommand';
import { adminApi } from '../api';
import { parseOntologyCsv } from '../ontologyCsv';
import type { OntologyCsvRow } from '../ontologyCsv';
import type { DomainOntology, OntologyImportInput } from '../types';

export function OntologyImport({
  domainId,
  version,
  close,
  saved,
}: {
  domainId: string;
  version: string;
  close: () => void;
  saved: (result: DomainOntology) => Promise<void>;
}) {
  const [preview, setPreview] = useState<{
    fileName: string;
    rows: OntologyCsvRow[];
    input: OntologyImportInput;
    warnings: string[];
  }>();
  const [fileError, setFileError] = useState<string>();
  const command = useCommand(
    (input: OntologyImportInput, key) => adminApi.importTypes(domainId, version, input, key),
    saved,
  );
  async function chooseFile(file?: File) {
    setPreview(undefined);
    setFileError(undefined);
    if (!file) return;
    if (file.size > 1_000_000) {
      setFileError('CSV file must be 1 MB or smaller.');
      return;
    }
    try {
      setPreview({ fileName: file.name, ...parseOntologyCsv(await file.text()) });
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'Could not read CSV file.');
    }
  }
  return (
    <Modal
      open
      width={800}
      title={`Import types into draft ${version}`}
      footer={null}
      closable={!command.isPending}
      mask={{ closable: !command.isPending }}
      keyboard={!command.isPending}
      onCancel={close}
    >
      <div className="page-stack">
        <Alert
          type="info"
          showIcon
          title="New types will be added to this draft. Existing types will be kept."
        />
        <p>
          Use the columns <strong>type,name,description</strong>. Type must be ENTITY or RELATION.
          Codes are generated automatically.{' '}
          <a href="/ontology-types-template.csv" download>
            Download CSV template
          </a>
        </p>
        <label>
          Choose CSV file
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={command.isPending}
            onChange={(event) => {
              void chooseFile(event.target.files?.[0]);
            }}
          />
        </label>
        {fileError && <Alert role="alert" type="error" title={fileError} />}
        {preview && (
          <>
            <p>
              {preview.fileName}: {preview.input.entityTypes.length} entity types and{' '}
              {preview.input.relationTypes.length} relation types
            </p>
            {preview.warnings.length > 0 && (
              <Alert
                role="alert"
                type="warning"
                title="Repeated names will receive different generated codes"
                description={preview.warnings.join(' ')}
              />
            )}
            <Table<OntologyCsvRow>
              rowKey="line"
              size="small"
              dataSource={preview.rows}
              pagination={{ pageSize: 10, showSizeChanger: false }}
              columns={[
                { title: 'Line', dataIndex: 'line' },
                { title: 'Type', dataIndex: 'type' },
                { title: 'Name', dataIndex: 'name' },
                { title: 'Description', dataIndex: 'description' },
              ]}
            />
          </>
        )}
        <MutationFeedback error={command.error} />
        <Space className="form-actions">
          <Button onClick={close} disabled={command.isPending}>
            Cancel
          </Button>
          <Button
            type="primary"
            disabled={!preview}
            loading={command.isPending}
            onClick={() => {
              if (preview) command.mutate(preview.input);
            }}
          >
            Import {preview?.rows.length ?? 0} types
          </Button>
        </Space>
      </div>
    </Modal>
  );
}
