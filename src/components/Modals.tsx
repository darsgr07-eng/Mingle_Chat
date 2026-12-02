import React from 'react';
import { Phone, Trash2, Video, X } from 'lucide-react';
import { Avatar } from './Avatar';
import type { CallType, ChatThread } from '../types/whatsapp';

interface ChatInfoModalProps {
  chat: ChatThread;
  onClose: () => void;
  onStartCall: (type: CallType) => void;
  onClearChat: () => void;
}

export const ChatInfoModal: React.FC<ChatInfoModalProps> = ({
  chat,
  onClose,
  onStartCall,
  onClearChat,
}) => {
  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#202C33] rounded-t-3xl sm:rounded-2xl max-h-[85vh] overflow-y-auto shadow-xl border border-black/10 dark:border-white/10">
        <div className="px-4 py-3 flex items-center justify-between border-b border-black/10 dark:border-white/10">
          <h2 className="text-base font-semibold text-[#111B21] dark:text-[#E9EDEF]">
            Assistant info
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-[#667781] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 text-center space-y-3">
          <Avatar src={chat.avatar} name={chat.title} size="xl" isOnline />
          <div>
            <h3 className="text-xl font-bold text-[#111B21] dark:text-[#E9EDEF]">
              {chat.title}
            </h3>
            <p className="text-sm text-[#667781] dark:text-[#8696A0]">
              AI Voice & Q&A Assistant
            </p>
          </div>

          <div className="flex justify-center gap-4 pt-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartCall('audio');
              }}
              className="px-5 py-2.5 rounded-2xl bg-[#F0F2F5] dark:bg-[#2A3942] text-[#008069] dark:text-[#00A884] text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer"
            >
              <Phone className="w-5 h-5" />
              <span>Voice Call</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartCall('video');
              }}
              className="px-5 py-2.5 rounded-2xl bg-[#F0F2F5] dark:bg-[#2A3942] text-[#008069] dark:text-[#00A884] text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer"
            >
              <Video className="w-5 h-5" />
              <span>Video Call</span>
            </button>
          </div>
        </div>

        <div className="px-5 pb-6 space-y-3">
          <div className="p-3.5 rounded-2xl bg-[#F0F2F5] dark:bg-[#2A3942]">
            <div className="text-xs font-semibold text-[#008069] dark:text-[#00A884]">
              About
            </div>
            <p className="text-sm text-[#111B21] dark:text-[#E9EDEF] mt-1">
              Answers every question across text, photos, voice notes, and live voice or video calls in any language.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              onClearChat();
              onClose();
            }}
            className="w-full px-4 py-3 rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 text-sm font-medium flex items-center gap-3 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear conversation</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const ImageLightbox: React.FC<{
  url: string;
  caption?: string;
  onClose: () => void;
}> = ({ url, caption, onClose }) => (
  <div
    onClick={onClose}
    className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4"
  >
    <button
      type="button"
      onClick={onClose}
      className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer"
      aria-label="Close preview"
    >
      <X className="w-6 h-6" />
    </button>
    <img
      src={url}
      alt={caption || 'Preview'}
      referrerPolicy="no-referrer"
      onClick={(e) => e.stopPropagation()}
      className="max-h-[82vh] max-w-full rounded-xl object-contain"
    />
    {caption && <p className="text-sm text-white/85 mt-3">{caption}</p>}
  </div>
);
