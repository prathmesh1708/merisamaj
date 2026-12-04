import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useMatrimonial } from './MatrimonialContext';
import PlanLockScreen from './components/PlanLockScreen';
import ChatRoomPage from '../chat/ChatRoomPage';

/**
 * Matrimonial chat. Since 2026-12-04 it is the main chat screen (ticks, delivered/seen,
 * notifications, voice notes, photos, videos, files, edit, reply, reactions, search…),
 * with the matrimonial rules enforced by the server (chat plan, accepted interest,
 * message limit, archived after marriage, blue ticks only with read receipts).
 */
const MatrimonialChatPage = () => {
  const navigate = useNavigate();
  const { isLocked } = useMatrimonial();

  // Plan without chat → upgrade screen instead of the conversation
  if (isLocked('chat')) {
    return (
      <div className="flex flex-col h-screen bg-slate-50">
        <div className="bg-white border-b border-slate-100 px-4 h-14 flex items-center gap-3 shrink-0">
          <button onClick={() => navigate(-1)} className="w-8 h-8 rounded-xl bg-gray-50 flex items-center justify-center text-slate-800">
            <ArrowLeft size={18} strokeWidth={2.5} />
          </button>
          <h1 className="text-[17px] font-bold text-slate-800">Chat</h1>
        </div>
        <PlanLockScreen title="Chat is a premium feature" description="Upgrade your plan to message your matches." />
      </div>
    );
  }

  return <ChatRoomPage chatType="matrimonial" />;
};

export default MatrimonialChatPage;
