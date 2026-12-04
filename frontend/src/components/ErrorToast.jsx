import { CircleAlert, X } from 'lucide-react';

export default function ErrorToast({ message, onClose }) {
  if (!message) return null;
  return <div className="toast" role="alert"><CircleAlert size={20} /><span>{message}</span>
    <button onClick={onClose} aria-label="Đóng"><X size={18} /></button></div>;
}
