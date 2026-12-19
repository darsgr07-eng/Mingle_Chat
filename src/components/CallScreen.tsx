import React, { useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Lock,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Send,
  Square,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { apiFetch, formatApiHttpError } from '../lib/api';
import { formatDuration, MINGLE_ASSISTANT_ID } from '../lib/seedData';
import {
  ASSISTANT_VOICES,
  playCallEndTone,
  speakAssistantText,
  startRingtone,
  stopActiveSpeech,
  type AssistantVoiceId,
  type PreferredLanguage,
} from '../lib/sound';
import type { CallLog, CallSignal, CallSignalType } from '../types/whatsapp';

interface CallScreenProps {
  call: CallLog;
  currentUid: string;
  userName: string;
  notificationsEnabled: boolean;
  preferredLanguage: PreferredLanguage;
  assistantVoice: AssistantVoiceId;
  onChangeVoice: (voice: AssistantVoiceId) => void;
  callSignals: CallSignal[];
  onSendSignal: (type: CallSignalType, payload: string) => Promise<void>;
  onAccept: () => void;
  onDecline: () => void;
  onEnd: (durationSec: number) => void;
  onSaveVoiceQa?: (question: string, answer: string) => Promise<void>;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export const CallScreen: React.FC<CallScreenProps> = ({
  call,
  currentUid,
  userName,
  notificationsEnabled,
  preferredLanguage,
  assistantVoice,
  onChangeVoice,
  callSignals,
  onSendSignal,
  onAccept,
  onDecline,
  onEnd,
  onSaveVoiceQa,
}) => {
  const isOutgoing = call.callerId === currentUid;
  const isGroupCall = Boolean(call.isGroup);
  const groupMemberCount = call.participantIds?.length || 0;
  const isAssistantCall =
    call.callerId === MINGLE_ASSISTANT_ID || call.calleeId === MINGLE_ASSISTANT_ID;
  const peerName = isGroupCall
    ? call.groupTitle || call.calleeName
    : isOutgoing
      ? call.calleeName
      : call.callerName;
  const peerAvatar = isGroupCall
    ? call.calleeAvatar || call.callerAvatar
    : isOutgoing
      ? call.calleeAvatar
      : call.callerAvatar;

  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [cameraOn, setCameraOn] = useState(call.callType === 'video');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [cameraAvailable, setCameraAvailable] = useState(false);

  // Assistant Q&A state
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [liveQuestion, setLiveQuestion] = useState('');
  const [liveAnswer, setLiveAnswer] = useState(
    'Tap "Ask by Voice" or type a question below — I will speak the answer aloud.'
  );
  const [typedQuestion, setTypedQuestion] = useState('');

  // WebRTC Peer Call state
  const [peerConnState, setPeerConnState] = useState<string>('Connecting audio...');
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [rtcReady, setRtcReady] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const offerSentRef = useRef(false);
  const processedSignalIdsRef = useRef<Set<string>>(new Set());
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const onSendSignalRef = useRef(onSendSignal);
  onSendSignalRef.current = onSendSignal;

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const greetedRef = useRef(false);

  // Ringtone while ringing
  useEffect(() => {
    if (call.status !== 'ringing') return;
    const stopRing = startRingtone(
      isOutgoing ? 'outgoing' : 'incoming',
      notificationsEnabled
    );
    return stopRing;
  }, [call.status, isOutgoing, notificationsEnabled]);

  // Call duration timer when connected
  useEffect(() => {
    if (call.status !== 'connected') return;
    const startedAt = Date.now();
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => {
      window.clearInterval(id);
    };
  }, [call.status]);

  // Welcome spoken greeting when connected (Assistant calls ONLY)
  useEffect(() => {
    if (!isAssistantCall || call.status !== 'connected') return;
    if (!greetedRef.current && speaker) {
      greetedRef.current = true;
      setSpeaking(true);
      speakAssistantText(
        `Hi ${userName.split(' ')[0] || 'there'}! I am MingleWaveChat Assistant. Ask me any question!`,
        () => setSpeaking(false),
        preferredLanguage,
        assistantVoice
      );
    }
  }, [isAssistantCall, call.status, speaker, userName, preferredLanguage, assistantVoice]);

  useEffect(() => {
    return () => {
      stopActiveSpeech();
    };
  }, []);

  // Local camera preview for video calls
  useEffect(() => {
    if (call.callType !== 'video' || call.status !== 'connected') return;
    let active = true;
    const startCam = async () => {
      if (!cameraOn || !navigator.mediaDevices?.getUserMedia) {
        if (streamRef.current && isAssistantCall) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        setCameraAvailable(false);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: isAssistantCall,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setCameraAvailable(true);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      } catch {
        setCameraAvailable(false);
      }
    };
    startCam();
    return () => {
      active = false;
      if (isAssistantCall && streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [call.callType, call.status, isAssistantCall, cameraOn]);

  // Initialize WebRTC peer connection when real user-to-user call is connected
  useEffect(() => {
    if (isAssistantCall || call.status !== 'connected') return;

    let cancelled = false;
    offerSentRef.current = false;
    processedSignalIdsRef.current.clear();
    pendingIceCandidatesRef.current = [];
    setHasRemoteVideo(false);
    setMediaNotice(null);
    setPeerConnState(call.callType === 'video' ? 'Connecting video & audio...' : 'Connecting audio...');

    const setupPeerConnection = async () => {
      let localStream: MediaStream | null = null;
      if (navigator.mediaDevices?.getUserMedia) {
        try {
          localStream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: call.callType === 'video',
          });
        } catch {
          if (call.callType === 'video') {
            try {
              localStream = await navigator.mediaDevices.getUserMedia({
                audio: true,
                video: false,
              });
              setMediaNotice('Camera unavailable — connected with audio only.');
            } catch {
              setMediaNotice('Mic/camera blocked — listening only.');
            }
          } else {
            setMediaNotice('Microphone permission blocked — listening only.');
          }
        }
      } else {
        setMediaNotice('Browser media devices unavailable — listening only.');
      }

      if (cancelled) {
        localStream?.getTracks().forEach((t) => t.stop());
        return;
      }

      if (localStream) {
        streamRef.current = localStream;
        const hasVid = localStream.getVideoTracks().length > 0;
        setCameraAvailable(hasVid);
        if (localVideoRef.current && hasVid) {
          localVideoRef.current.srcObject = localStream;
        }
      } else {
        setCameraAvailable(false);
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;

      if (localStream) {
        localStream.getTracks().forEach((track) => {
          pc.addTrack(track, localStream!);
        });
      } else {
        pc.addTransceiver('audio', { direction: 'recvonly' });
        if (call.callType === 'video') {
          pc.addTransceiver('video', { direction: 'recvonly' });
        }
      }

      pc.ontrack = (event) => {
        const track = event.track;
        if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
          remoteStream.addTrack(track);
        }
        if (track.kind === 'video') {
          setHasRemoteVideo(true);
          track.onended = () => {
            if (remoteStream.getVideoTracks().length === 0) {
              setHasRemoteVideo(false);
            }
          };
        }
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
          remoteVideoRef.current.play().catch(() => {});
        }
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = remoteStream;
          remoteAudioRef.current.play().catch(() => {});
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          onSendSignalRef.current('candidate', JSON.stringify(event.candidate.toJSON())).catch(
            () => {}
          );
        }
      };

      pc.onconnectionstatechange = () => {
        if (cancelled) return;
        const state = pc.connectionState;
        if (state === 'connected') {
          setPeerConnState('Connected · Live');
        } else if (state === 'connecting') {
          setPeerConnState('Connecting peer...');
        } else if (state === 'disconnected' || state === 'failed') {
          setPeerConnState('Reconnecting...');
        }
      };

      setRtcReady(true);

      if (isOutgoing && !offerSentRef.current) {
        offerSentRef.current = true;
        try {
          const offer = await pc.createOffer();
          if (cancelled) return;
          await pc.setLocalDescription(offer);
          await onSendSignalRef.current('offer', JSON.stringify(offer));
        } catch {
          setPeerConnState('Waiting for peer...');
        }
      }
    };

    setupPeerConnection();

    return () => {
      cancelled = true;
      setRtcReady(false);
      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      remoteStreamRef.current = null;
    };
  }, [isAssistantCall, call.callId, call.status, call.callType, isOutgoing]);

  // Process incoming WebRTC signals from Firestore
  useEffect(() => {
    if (isAssistantCall || !rtcReady || !pcRef.current) return;
    const pc = pcRef.current;

    const flushPendingIce = async () => {
      if (!pc.remoteDescription) return;
      while (pendingIceCandidatesRef.current.length > 0) {
        const candidateInit = pendingIceCandidatesRef.current.shift();
        if (!candidateInit) continue;
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidateInit));
        } catch {
          // Ignore invalid candidate
        }
      }
    };

    const handleSignals = async () => {
      for (const sig of callSignals) {
        if (sig.senderId === currentUid) continue;
        if (processedSignalIdsRef.current.has(sig.signalId)) continue;
        processedSignalIdsRef.current.add(sig.signalId);

        try {
          if (sig.type === 'offer' && !isOutgoing && pc.signalingState === 'stable') {
            const desc = JSON.parse(sig.payload) as RTCSessionDescriptionInit;
            await pc.setRemoteDescription(new RTCSessionDescription(desc));
            await flushPendingIce();
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await onSendSignalRef.current('answer', JSON.stringify(answer));
          } else if (sig.type === 'answer' && isOutgoing) {
            if (pc.signalingState === 'have-local-offer') {
              const desc = JSON.parse(sig.payload) as RTCSessionDescriptionInit;
              await pc.setRemoteDescription(new RTCSessionDescription(desc));
              await flushPendingIce();
            }
          } else if (sig.type === 'candidate') {
            const candidateInit = JSON.parse(sig.payload) as RTCIceCandidateInit;
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(candidateInit));
            } else {
              pendingIceCandidatesRef.current.push(candidateInit);
            }
          }
        } catch {
          // Ignore out-of-order signaling glitch
        }
      }
    };

    handleSignals();
  }, [isAssistantCall, rtcReady, callSignals, currentUid, isOutgoing]);

  // Sync mute, camera, and speaker controls to active WebRTC tracks
  useEffect(() => {
    if (isAssistantCall) return;
    streamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }, [isAssistantCall, muted]);

  useEffect(() => {
    if (isAssistantCall) return;
    streamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = cameraOn;
    });
  }, [isAssistantCall, cameraOn]);

  useEffect(() => {
    if (isAssistantCall) return;
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = !speaker;
    }
  }, [isAssistantCall, speaker]);

  const askAssistantInCall = async (payload: {
    message?: string;
    audioDataUrl?: string;
  }) => {
    setThinking(true);
    try {
      const res = await apiFetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: payload.message || '',
          audioDataUrl: payload.audioDataUrl || '',
          userName,
          preferredLanguage,
          voiceType: assistantVoice,
          history: [],
        }),
      });
      const rawText = await res.text();
      let data: { reply?: string; transcript?: string; error?: string } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        data = {
          error: res.ok ? rawText : formatApiHttpError(res.status, rawText),
        };
      }
      if (!res.ok) {
        setLiveAnswer(data.error || 'Could not reach MingleWaveChat Assistant.');
        return;
      }
      const qText = data.transcript || payload.message || 'Voice question';
      const aText = data.reply || 'Here is what I found.';
      setLiveQuestion(qText);
      setLiveAnswer(aText);
      if (onSaveVoiceQa) {
        onSaveVoiceQa(qText, aText).catch(() => {});
      }
      if (speaker) {
        setSpeaking(true);
        speakAssistantText(aText, () => setSpeaking(false), preferredLanguage, assistantVoice);
      }
    } catch (err) {
      setLiveAnswer(
        err instanceof Error && err.message
          ? err.message
          : 'Network error while asking MingleWaveChat Assistant.'
      );
    } finally {
      setThinking(false);
    }
  };

  const toggleVoiceQuestion = async () => {
    if (muted) return;
    if (listening) {
      setListening(false);
      const rec = recorderRef.current;
      const recordedMime = rec?.mimeType || chunksRef.current[0]?.type || 'audio/webm';
      recorderRef.current = null;
      if (rec && rec.state !== 'inactive') {
        await new Promise<void>((resolve) => {
          rec.onstop = () => {
            rec.stream.getTracks().forEach((t) => t.stop());
            resolve();
          };
          rec.stop();
        });
      }
      if (chunksRef.current.length > 0) {
        const blob = new Blob(chunksRef.current, { type: recordedMime });
        if (blob.size > 200) {
          const audioDataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => resolve('');
            reader.readAsDataURL(blob);
          });
          if (audioDataUrl) {
            await askAssistantInCall({ audioDataUrl });
            return;
          }
        }
      }
      setLiveAnswer('No audio captured — tap to ask again or type your question below.');
      return;
    }

    stopActiveSpeech();
    setSpeaking(false);
    chunksRef.current = [];
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      recorderRef.current = rec;
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.start();
      setListening(true);
    } catch {
      setLiveAnswer('Microphone unavailable — type your question below and I will speak the answer.');
    }
  };

  const handleHangup = () => {
    stopActiveSpeech();
    playCallEndTone(notificationsEnabled);
    onEnd(elapsedSec);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B141A] text-white flex flex-col justify-between overflow-hidden">
      <div
        className="absolute inset-0 opacity-30 pointer-events-none"
        style={{
          background: 'radial-gradient(circle at 50% 25%, #008069 0%, #0B141A 70%)',
        }}
      />

      {!isAssistantCall && call.status === 'connected' && (
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      )}

      {/* Top Info Bar */}
      <div className="relative z-10 pt-8 pb-3 px-6 text-center space-y-1.5">
        <div className="inline-flex items-center gap-1.5 text-xs text-white/70">
          <Lock className="w-3.5 h-3.5 text-[#25D366]" />
          <span>
            {isAssistantCall
              ? 'MingleWaveChat Voice & Video Assistant'
              : isGroupCall
                ? `MingleWaveChat Group ${call.callType === 'video' ? 'Video' : 'Voice'} Call`
                : `MingleWaveChat ${call.callType === 'video' ? 'Video' : 'Voice'} Call`}
          </span>
        </div>
        <h2 className="text-2xl font-bold tracking-tight">{peerName}</h2>
        {isGroupCall && (
          <p className="text-xs text-white/65 tabular-nums">
            {groupMemberCount} group {groupMemberCount === 1 ? 'member' : 'members'}
          </p>
        )}
        <p className="text-sm text-white/80 tabular-nums">
          {call.status === 'ringing'
            ? isOutgoing
              ? isAssistantCall
                ? 'Connecting...'
                : isGroupCall
                  ? `Ringing ${Math.max(1, groupMemberCount - 1)} members...`
                  : 'Ringing...'
              : isGroupCall
                ? `${call.callerName} started a group ${call.callType} call...`
                : `Incoming ${call.callType} call...`
            : call.status === 'connected'
              ? isAssistantCall
                ? speaking
                  ? `Speaking · ${formatDuration(elapsedSec)}`
                  : thinking
                    ? `Thinking · ${formatDuration(elapsedSec)}`
                    : listening
                      ? `Listening · ${formatDuration(elapsedSec)}`
                      : formatDuration(elapsedSec)
                : isGroupCall
                  ? `${peerConnState === 'Connected · Live' ? 'Group call live' : peerConnState} · ${formatDuration(elapsedSec)}`
                  : `${peerConnState} · ${formatDuration(elapsedSec)}`
              : 'Call ended'}
        </p>

        {isAssistantCall && (
          <div className="pt-1 flex justify-center">
            <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs text-white/90">
              <Volume2 className="w-3.5 h-3.5 text-[#25D366]" />
              <select
                aria-label="Call assistant voice type"
                value={assistantVoice}
                onChange={(e) => onChangeVoice(e.target.value as AssistantVoiceId)}
                className="bg-transparent text-xs font-medium text-white focus:outline-none cursor-pointer"
              >
                {ASSISTANT_VOICES.map((voice) => (
                  <option key={voice.id} value={voice.id} className="bg-[#202C33] text-white">
                    {voice.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>

      {/* Center Interactive Area */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 gap-4 overflow-y-auto">
        {call.callType === 'video' && call.status === 'connected' ? (
          <div className="relative w-full max-w-xl h-[300px] sm:h-[380px] rounded-3xl overflow-hidden bg-[#182229] border border-white/10 flex flex-col items-center justify-center">
            {isAssistantCall ? (
              cameraOn && cameraAvailable ? (
                <video
                  ref={(el) => {
                    localVideoRef.current = el;
                    if (el && streamRef.current) el.srcObject = streamRef.current;
                  }}
                  autoPlay
                  muted
                  playsInline
                  className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
                />
              ) : (
                <div className="relative z-10 flex flex-col items-center justify-center p-4">
                  <Avatar src={peerAvatar} name={peerName} size="xl" />
                  <p className="mt-3 text-xs text-white/75">
                    {peerName} · Live Video Q&A
                  </p>
                </div>
              )
            ) : (
              <>
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`absolute inset-0 w-full h-full object-cover ${
                    hasRemoteVideo ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`}
                />
                {!hasRemoteVideo && (
                  <div className="relative z-10 flex flex-col items-center justify-center p-4">
                    <Avatar src={peerAvatar} name={peerName} size="xl" />
                    <p className="mt-3 text-xs text-white/75">
                      {peerName} · Waiting for peer camera
                    </p>
                  </div>
                )}
              </>
            )}

            <div className="absolute bottom-3 right-3 z-20 w-24 h-32 rounded-2xl overflow-hidden bg-[#202C33] border border-white/20 shadow-xl flex items-center justify-center">
              {cameraOn && cameraAvailable ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              ) : (
                <div className="text-center px-2">
                  <VideoOff className="w-5 h-5 mx-auto text-white/60 mb-1" />
                  <span className="text-[10px] text-white/60">
                    {cameraOn ? 'You' : 'Camera off'}
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="p-2 rounded-full border border-white/15 bg-white/5">
            <Avatar src={peerAvatar} name={peerName} size="xl" />
          </div>
        )}

        {!isAssistantCall && mediaNotice && (
          <div className="px-3.5 py-2 rounded-xl bg-amber-500/20 border border-amber-400/30 text-xs text-amber-200 text-center max-w-md">
            {mediaNotice}
          </div>
        )}

        {isAssistantCall && call.status === 'connected' && (
          <div className="w-full max-w-md space-y-3">
            <div className="p-4 rounded-2xl bg-[#202C33]/90 border border-white/10 space-y-2 text-left">
              {liveQuestion && (
                <p dir="auto" className="text-xs text-[#25D366] font-medium">
                  You asked: “{liveQuestion}”
                </p>
              )}
              <p dir="auto" className="text-sm text-white/95 leading-relaxed max-h-36 overflow-y-auto">
                {thinking ? 'Thinking of the best answer...' : liveAnswer}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={muted || thinking}
                onClick={toggleVoiceQuestion}
                className={`flex-1 py-3 px-4 rounded-full font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  listening
                    ? 'bg-red-500 hover:bg-red-600 text-white'
                    : 'bg-[#00A884] hover:bg-[#008F72] text-white disabled:opacity-50'
                }`}
              >
                {thinking ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Answering...</span>
                  </>
                ) : listening ? (
                  <>
                    <Square className="w-4 h-4 fill-white" />
                    <span>Stop & Get Answer</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4" />
                    <span>Tap to Ask by Voice</span>
                  </>
                )}
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!typedQuestion.trim() || thinking) return;
                const q = typedQuestion.trim();
                setTypedQuestion('');
                askAssistantInCall({ message: q });
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={typedQuestion}
                onChange={(e) => setTypedQuestion(e.target.value)}
                placeholder="Or type a question to hear it spoken..."
                className="flex-1 px-4 py-2.5 rounded-full bg-white/10 text-sm text-white placeholder:text-white/50 focus:outline-none focus:ring-1 focus:ring-[#00A884]"
              />
              <button
                type="submit"
                disabled={!typedQuestion.trim() || thinking}
                className="w-10 h-10 rounded-full bg-[#00A884] disabled:opacity-40 flex items-center justify-center cursor-pointer"
                aria-label="Ask typed question"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="relative z-10 pb-8 pb-safe pt-3 px-6">
        {call.status === 'ringing' && !isOutgoing ? (
          <div className="max-w-xs mx-auto flex items-center justify-around">
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  playCallEndTone(notificationsEnabled);
                  onDecline();
                }}
                className="w-16 h-16 rounded-full bg-red-600 hover:bg-red-700 active:scale-95 flex items-center justify-center shadow-lg transition-transform cursor-pointer"
                aria-label="Decline call"
              >
                <PhoneOff className="w-7 h-7" />
              </button>
              <span className="text-xs text-white/75">Decline</span>
            </div>

            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={onAccept}
                className="w-16 h-16 rounded-full bg-[#25D366] hover:bg-[#1DAA61] active:scale-95 flex items-center justify-center shadow-lg transition-transform cursor-pointer"
                aria-label="Accept call"
              >
                <Phone className="w-7 h-7" />
              </button>
              <span className="text-xs text-white/75">Accept</span>
            </div>
          </div>
        ) : (
          <div className="max-w-sm mx-auto bg-[#202C33]/95 backdrop-blur-md rounded-3xl px-5 py-3.5 flex items-center justify-between border border-white/10 shadow-xl">
            <button
              type="button"
              onClick={() => {
                if (speaker && isAssistantCall) stopActiveSpeech();
                setSpeaker((v) => !v);
              }}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                speaker ? 'bg-white text-[#111B21]' : 'bg-white/10 text-white hover:bg-white/20'
              }`}
              aria-label="Toggle speaker"
            >
              {speaker ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => setCameraOn((v) => !v)}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                cameraOn ? 'bg-white text-[#111B21]' : 'bg-white/10 text-white hover:bg-white/20'
              }`}
              aria-label="Toggle video"
            >
              {cameraOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={() => setMuted((v) => !v)}
              className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                muted ? 'bg-white text-[#111B21]' : 'bg-white/10 text-white hover:bg-white/20'
              }`}
              aria-label="Toggle mute"
            >
              {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={handleHangup}
              className="w-12 h-12 rounded-full bg-red-600 hover:bg-red-700 active:scale-95 text-white flex items-center justify-center transition-transform cursor-pointer"
              aria-label="End call"
            >
              <PhoneOff className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
