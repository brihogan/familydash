import { useNavigate, useParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import ReportViewer from '../components/print/ReportViewer.jsx';

/** A finished report on a page of its own (from the Print page's list). */
export default function PrintReportPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  return (
    <ReportViewer
      id={id}
      className="h-[calc(100dvh-4rem)] py-2"
      leading={(
        <button
          onClick={() => navigate('/print')}
          className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
        >
          <FontAwesomeIcon icon={faArrowLeft} className="mr-2" />Back
        </button>
      )}
    />
  );
}
