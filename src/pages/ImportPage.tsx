import { useMemo, useState } from 'react';
import { AlertCircle, ArrowLeft, Check, Import } from 'lucide-react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { parseImportText } from '../lib/utils';
import { useRecallStore } from '../store/useRecallStore';

export function ImportPage() {
  const { setId = '' } = useParams();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [termColumn, setTermColumn] = useState(0);
  const [definitionColumn, setDefinitionColumn] = useState(1);
  const [importing, setImporting] = useState(false);
  const studySet = useRecallStore((state) => state.sets.find((item) => item.id === setId));
  const importCards = useRecallStore((state) => state.importCards);
  const rows = useMemo(() => parseImportText(text), [text]);
  const columnCount = Math.max(2, ...rows.map((row) => row.cells.length));
  const evaluated = rows.map((row) => ({
    ...row,
    term: row.cells[termColumn]?.trim() ?? '',
    definition: row.cells[definitionColumn]?.trim() ?? '',
    validSelection: termColumn !== definitionColumn && Boolean(row.cells[termColumn]?.trim()) && Boolean(row.cells[definitionColumn]?.trim())
  }));
  const validRows = evaluated.filter((row) => row.validSelection);
  const invalidRows = evaluated.filter((row) => !row.validSelection);

  if (!studySet) return <Navigate to="/library" replace />;

  async function completeImport() {
    if (!validRows.length || importing) return;
    setImporting(true);
    try {
      await importCards(setId, validRows.map((row) => ({ term: row.term, definition: row.definition })));
      navigate(`/sets/${setId}`);
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="page import-page">
      <Link to={`/sets/${setId}`} className="back-link"><ArrowLeft size={18} /> <span>{studySet.title}</span></Link>
      <PageHeader title="Import cards" description="Copy rows from Excel, Sheets or another flashcard app and paste them here." />

      <section className="import-workspace">
        <div className="import-panel">
          <div className="panel-heading"><span className="step-number">1</span><h2>Paste rows</h2></div>
          <textarea
            className="text-input"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={'hej\thello\ntack\tthank you\nhej då\tgoodbye'}
            spellCheck={false}
            aria-label="Rows to import"
            aria-describedby="paste-hint"
          />
          <p className="paste-hint" id="paste-hint">One card per row, split by a tab, comma, semicolon or spaced dash. You can also put the term on one line and the definition on the next.</p>
        </div>

        <div className="import-panel">
          <div className="panel-heading"><span className="step-number">2</span><h2>Check the cards</h2></div>

          <div className="column-mapping">
            <label><span>Term</span><select className="text-input" value={termColumn} onChange={(event) => setTermColumn(Number(event.target.value))}>{Array.from({ length: columnCount }, (_, index) => <option key={index} value={index}>Column {index + 1}</option>)}</select></label>
            <label><span>Definition</span><select className="text-input" value={definitionColumn} onChange={(event) => setDefinitionColumn(Number(event.target.value))}>{Array.from({ length: columnCount }, (_, index) => <option key={index} value={index}>Column {index + 1}</option>)}</select></label>
          </div>

          {!text.trim() ? (
            <div className="preview-empty"><Import size={26} /><p>Your cards show up here.</p></div>
          ) : (
            <>
              <div className="preview-summary" role="status">
                <span className="success-text"><Check size={17} /> {validRows.length} ready</span>
                {invalidRows.length > 0 && <span className="error-text"><AlertCircle size={17} /> {invalidRows.length} missing a term or definition</span>}
              </div>
              {termColumn === definitionColumn && <div className="inline-alert" role="alert"><AlertCircle size={18} /> Choose two different columns.</div>}
              <div className="import-table" role="table" aria-label="Import preview" tabIndex={0}>
                <div className="import-table__header" role="row"><span role="columnheader">#</span><span role="columnheader">Term</span><span role="columnheader">Definition</span><span role="columnheader"><span className="sr-only">Status</span></span></div>
                {evaluated.slice(0, 50).map((row) => (
                  <div key={row.index} className={`import-table__row${row.validSelection ? '' : ' is-invalid'}`} role="row">
                    <span role="cell">{row.index}</span>
                    <strong role="cell">{row.term || '—'}</strong>
                    <span role="cell">{row.definition || '—'}</span>
                    <span role="cell">{row.validSelection ? <Check size={17} role="img" aria-label="Ready" /> : <AlertCircle size={17} role="img" aria-label="Skipped" />}</span>
                  </div>
                ))}
              </div>
              {evaluated.length > 50 && <p className="table-note">Showing the first 50 of {evaluated.length} rows.</p>}
            </>
          )}

          <div className="import-actions">
            <Link to={`/sets/${setId}`} className="button button--ghost">Cancel</Link>
            <button className="button button--primary" disabled={!validRows.length || termColumn === definitionColumn || importing} onClick={() => void completeImport()}>
              {importing ? 'Importing…' : validRows.length ? `Import ${validRows.length} ${validRows.length === 1 ? 'card' : 'cards'}` : 'Import cards'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
