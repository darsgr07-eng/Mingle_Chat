import React, { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Circle,
  Crown,
  Download,
  FileText,
  Hand,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Phone,
  PhoneOff,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  Square,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { apiFetch, formatApiHttpError } from '../lib/api';
import type { CallRecordingItem } from '../lib/features';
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
  announceCallerName?: boolean;
  isGhostCall?: boolean;
  isPremium?: boolean;
  onSaveRecording?: (item: CallRecordingItem) => void;
  onOpenPremium?: () => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

type VideoEffectId = 'none' | 'blur' | 'warm' | 'bw' | 'glow' | 'vivid' | 'cool';

const VIDEO_EFFECTS: { id: VideoEffectId; label: string; cssFilter: string }[] = [
  { id: 'none', label: 'Normal', cssFilter: 'none' },
  { id: 'blur', label: 'Soft Blur', cssFilter: 'blur(2.5px) brightness(1.05)' },
  { id: 'warm', label: 'Warm', cssFilter: 'sepia(0.28) saturate(1.25) brightness(1.05)' },
  { id: 'bw', label: 'B&W', cssFilter: 'grayscale(1) contrast(1.1)' },
  { id: 'glow', label: 'Glow', cssFilter: 'brightness(1.14) contrast(1.06) saturate(1.12)' },
  { id: 'vivid', label: 'Vivid', cssFilter: 'saturate(1.55) contrast(1.08)' },
  { id: 'cool', label: 'Cool', cssFilter: 'hue-rotate(18deg) saturate(1.15) brightness(1.03)' },
];

const CALL_REACTIONS = ['👍', '❤️', '😂', '👏', '🔥', '😮'];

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
  announceCallerName = true,
  isGhostCall = false,
  isPremium = false,
  onSaveRecording,
  onOpenPremium,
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
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [cameraAvailable, setCameraAvailable] = useState(false);

  // Advanced Call Controls (Requested: Noise Cancellation, Screen Share, Effects, Raise Hand, Recording)
  const [noiseCancel, setNoiseCancel] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [videoEffect, setVideoEffect] = useState<VideoEffectId>('none');
  const [showEffectsBar, setShowEffectsBar] = useState(false);
  const [showReactionsBar, setShowReactionsBar] = useState(false);
  const [showEncryptionInfo, setShowEncryptionInfo] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [peerHandRaised, setPeerHandRaised] = useState(false);
  const [floatingReaction, setFloatingReaction] = useState<{ emoji: string; who: string; id: number } | null>(null);

  // Call Recording & Transcription
  const [recordingCall, setRecordingCall] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [savedRecNotice, setSavedRecNotice] = useState<{
    item: CallRecordingItem;
    downloadUrl: string;
  } | null>(null);
  const [transcribingRec, setTranscribingRec] = useState(false);
  const [summarizingRec, setSummarizingRec] = useState(false);

  // Assistant Q&A state
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [liveQuestion, setLiveQuestion] = useState('');
  const [liveAnswer, setLiveAnswer] = useState(
    'Tap "Ask by Voice" or type below — I will talk back live during the call!'
  );
  const [typedQuestion, setTypedQuestion] = useState('');
  const [autoHandsFree, setAutoHandsFree] = useState(isPremium);

  // WebRTC Peer Call state
  const [peerConnState, setPeerConnState] = useState<string>('Connecting audio...');
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [rtcReady, setRtcReady] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const offerSentRef = useRef(false);
  const processedSignalIdsRef = useRef<Set<string>>(new Set());
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const onSendSignalRef = useRef(onSendSignal);
  onSendSignalRef.current = onSendSignal;

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const callRecorderRef = useRef<MediaRecorder | null>(null);
  const callRecChunksRef = useRef<Blob[]>([]);
  const callRecTimerRef = useRef<number | null>(null);
  const greetedRef = useRef(false);
  const announcedCallerRef = useRef(false);

  const activeEffectCss =
    VIDEO_EFFECTS.find((e) => e.id === videoEffect)?.cssFilter || 'none';

  const showNotice = (msg: string) => {
    setMediaNotice(msg);
    window.setTimeout(() => {
      setMediaNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const emitFloatingReaction = (emoji: string, who: string) => {
    const id = Date.now();
    setFloatingReaction({ emoji, who, id });
    window.setTimeout(() => {
      setFloatingReaction((prev) => (prev?.id === id ? null : prev));
    }, 2400);
  };

  const sendDataChannelEvent = (payload: Record<string, unknown>) => {
    const dc = dataChannelRef.current;
    if (dc && dc.readyState === 'open') {
      try {
        dc.send(JSON.stringify(payload));
      } catch {
        // Ignore transient data channel error
      }
    }
  };

  const attachDataChannelHandlers = (dc: RTCDataChannel) => {
    dataChannelRef.current = dc;
    dc.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data || '{}')) as {
          kind?: string;
          raised?: boolean;
          emoji?: string;
          who?: string;
          effect?: VideoEffectId;
        };
        if (msg.kind === 'hand') {
          setPeerHandRaised(Boolean(msg.raised));
        } else if (msg.kind === 'reaction' && msg.emoji) {
          emitFloatingReaction(msg.emoji, msg.who || peerName);
        }
      } catch {
        // Ignore malformed event
      }
    };
  };

  // Ringtone + Announce Caller Name Aloud while incoming call rings
  useEffect(() => {
    if (call.status !== 'ringing') return;
    const stopRing = startRingtone(
      isOutgoing ? 'outgoing' : 'incoming',
      notificationsEnabled
    );
    if (!isOutgoing && announceCallerName && !announcedCallerRef.current && notificationsEnabled) {
      announcedCallerRef.current = true;
      const timer = window.setTimeout(() => {
        speakAssistantText(
          `Incoming ${call.callType === 'video' ? 'video' : 'voice'} call from ${peerName}`,
          () => {},
          'english',
          assistantVoice
        );
      }, 650);
      return () => {
        window.clearTimeout(timer);
        stopActiveSpeech();
        stopRing();
      };
    }
    return stopRing;
  }, [
    call.status,
    call.callType,
    isOutgoing,
    notificationsEnabled,
    announceCallerName,
    peerName,
    assistantVoice,
  ]);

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
        `Hi ${userName.split(' ')[0] || 'there'}! Main MingleWaveChat AI Assistant hoon. Boliye, main aapki kya madad kar sakta hoon?`,
        () => setSpeaking(false),
        preferredLanguage,
        assistantVoice
      );
    }
  }, [isAssistantCall, call.status, speaker, userName, preferredLanguage, assistantVoice]);

  useEffect(() => {
    return () => {
      stopActiveSpeech();
      if (callRecTimerRef.current) window.clearInterval(callRecTimerRef.current);
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Local camera preview for Assistant video calls
  useEffect(() => {
    if (!isAssistantCall || call.callType !== 'video' || call.status !== 'connected') return;
    if (screenSharing) return;
    let active = true;
    const startCam = async () => {
      if (!cameraOn || !navigator.mediaDevices?.getUserMedia) {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        setCameraAvailable(false);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: {
            noiseSuppression: noiseCancel,
            echoCancellation: noiseCancel,
            autoGainControl: noiseCancel,
          },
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
    void startCam();
    return () => {
      active = false;
      if (streamRef.current && !screenSharing) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [call.callType, call.status, isAssistantCall, cameraOn, facingMode, noiseCancel, screenSharing]);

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
            audio: {
              noiseSuppression: noiseCancel,
              echoCancellation: noiseCancel,
              autoGainControl: noiseCancel,
            },
            video: call.callType === 'video' ? { facingMode: { ideal: 'user' } } : false,
          });
        } catch {
          if (call.callType === 'video') {
            try {
              localStream = await navigator.mediaDevices.getUserMedia({
                audio: {
                  noiseSuppression: noiseCancel,
                  echoCancellation: noiseCancel,
                  autoGainControl: noiseCancel,
                },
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

      // Peer-to-peer RTCDataChannel for Raise Hand & Reactions (instant, zero DB cost)
      if (isOutgoing) {
        const dc = pc.createDataChannel('call-events');
        attachDataChannelHandlers(dc);
      } else {
        pc.ondatachannel = (ev) => {
          attachDataChannelHandlers(ev.channel);
        };
      }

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
          setPeerConnState('Connected · E2E Encrypted');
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

    void setupPeerConnection();

    return () => {
      cancelled = true;
      setRtcReady(false);
      dataChannelRef.current = null;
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

    void handleSignals();
  }, [isAssistantCall, rtcReady, callSignals, currentUid, isOutgoing]);

  // Sync mute, camera, noise cancellation, and speaker controls
  useEffect(() => {
    if (isAssistantCall) return;
    streamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }, [isAssistantCall, muted]);

  useEffect(() => {
    if (isAssistantCall || screenSharing) return;
    streamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = cameraOn;
    });
  }, [isAssistantCall, cameraOn, screenSharing]);

  useEffect(() => {
    if (isAssistantCall) return;
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = !speaker;
    }
  }, [isAssistantCall, speaker]);

  const handleToggleNoiseCancellation = async () => {
    const next = !noiseCancel;
    setNoiseCancel(next);
    const audioTracks = streamRef.current?.getAudioTracks() || [];
    for (const track of audioTracks) {
      try {
        await track.applyConstraints({
          noiseSuppression: next,
          echoCancellation: next,
          autoGainControl: next,
        });
      } catch {
        // Device may not support dynamic constraints
      }
    }
    showNotice(
      next
        ? 'Noise / Voice Cancellation ON (Echo + Background filter active)'
        : 'Noise Cancellation OFF (Raw mic audio)'
    );
  };

  const handleToggleScreenShare = async () => {
    if (screenSharing) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      setScreenSharing(false);
      // Restore camera track on PeerConnection
      const camTrack = streamRef.current?.getVideoTracks()[0];
      if (pcRef.current && camTrack) {
        const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(camTrack).catch(() => {});
      }
      if (localVideoRef.current && streamRef.current) {
        localVideoRef.current.srcObject = streamRef.current;
      }
      showNotice('Screen sharing stopped.');
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      showNotice('Screen sharing is not supported on this mobile browser. Use Chrome/Edge on Android or Desktop.');
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;
      screenStreamRef.current = displayStream;
      setScreenSharing(true);
      setCameraAvailable(true);

      if (pcRef.current) {
        const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) {
          await sender.replaceTrack(screenTrack).catch(() => {});
        } else {
          pcRef.current.addTrack(screenTrack, displayStream);
        }
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = displayStream;
      }

      screenTrack.onended = () => {
        setScreenSharing(false);
        screenStreamRef.current = null;
        const camTrack = streamRef.current?.getVideoTracks()[0];
        if (pcRef.current && camTrack) {
          const s = pcRef.current.getSenders().find((sn) => sn.track?.kind === 'video');
          if (s) s.replaceTrack(camTrack).catch(() => {});
        }
        if (localVideoRef.current && streamRef.current) {
          localVideoRef.current.srcObject = streamRef.current;
        }
      };
      showNotice('Sharing your screen live!');
    } catch {
      showNotice('Screen sharing cancelled or blocked.');
    }
  };

  const handleFlipCamera = async () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    if (isAssistantCall || screenSharing) return;
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: nextFacing } },
        audio: false,
      });
      const newVidTrack = newStream.getVideoTracks()[0];
      if (!newVidTrack) return;
      const oldVidTrack = streamRef.current?.getVideoTracks()[0];
      if (oldVidTrack) {
        streamRef.current?.removeTrack(oldVidTrack);
        oldVidTrack.stop();
      }
      streamRef.current?.addTrack(newVidTrack);
      if (pcRef.current) {
        const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) await sender.replaceTrack(newVidTrack).catch(() => {});
      }
      if (localVideoRef.current && streamRef.current) {
        localVideoRef.current.srcObject = streamRef.current;
      }
    } catch {
      showNotice('Second camera not available on this device.');
    }
  };

  const handleToggleHandRaise = () => {
    const next = !handRaised;
    setHandRaised(next);
    sendDataChannelEvent({ kind: 'hand', raised: next, who: userName });
    if (next) {
      emitFloatingReaction('✋', 'You raised your hand');
    }
  };

  const handleSendReaction = (emoji: string) => {
    emitFloatingReaction(emoji, 'You');
    sendDataChannelEvent({ kind: 'reaction', emoji, who: userName });
    setShowReactionsBar(false);
  };

  const handleToggleCallRecording = async () => {
    if (recordingCall) {
      if (callRecTimerRef.current) {
        window.clearInterval(callRecTimerRef.current);
        callRecTimerRef.current = null;
      }
      const rec = callRecorderRef.current;
      callRecorderRef.current = null;
      setRecordingCall(false);
      const recDuration = Math.max(1, recordSec);
      setRecordSec(0);
      if (rec && rec.state !== 'inactive') {
        await new Promise<void>((resolve) => {
          rec.onstop = () => resolve();
          rec.stop();
        });
      }
      if (callRecChunksRef.current.length > 0) {
        const blob = new Blob(callRecChunksRef.current, { type: 'audio/webm' });
        const downloadUrl = URL.createObjectURL(blob);
        const audioDataUrl =
          blob.size <= 130_000
            ? await new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result || ''));
                reader.onerror = () => resolve('');
                reader.readAsDataURL(blob);
              })
            : undefined;
        const item: CallRecordingItem = {
          id: `rec_${Date.now()}`,
          callId: call.callId,
          peerName,
          callType: call.callType,
          durationSec: recDuration,
          createdAtMs: Date.now(),
          transcript: '',
          summary: '',
          audioDataUrl,
        };
        setSavedRecNotice({ item, downloadUrl });
        onSaveRecording?.(item);
        showNotice('Call recording saved! Tap Transcribe or Summary below.');
      }
      return;
    }

    // Start recording call audio (prefer mic stream, fallback to request mic)
    try {
      callRecChunksRef.current = [];
      let recStream: MediaStream | null = null;
      const tracks: MediaStreamTrack[] = [];
      streamRef.current?.getAudioTracks().forEach((t) => tracks.push(t));
      remoteStreamRef.current?.getAudioTracks().forEach((t) => tracks.push(t));
      if (tracks.length > 0) {
        recStream = new MediaStream(tracks);
      } else {
        recStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      const recorder = new MediaRecorder(recStream);
      callRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) callRecChunksRef.current.push(ev.data);
      };
      recorder.start();
      setRecordingCall(true);
      setRecordSec(0);
      callRecTimerRef.current = window.setInterval(() => {
        setRecordSec((s) => s + 1);
      }, 1000);
      showNotice('Recording call audio...');
    } catch {
      showNotice('Microphone unavailable — cannot record call.');
    }
  };

  const handleTranscribeRecording = async () => {
    if (!savedRecNotice || transcribingRec) return;
    if (!savedRecNotice.item.audioDataUrl) {
      showNotice('Recording file too large for inline transcription — download the audio file.');
      return;
    }
    setTranscribingRec(true);
    try {
      const res = await apiFetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioDataUrl: savedRecNotice.item.audioDataUrl }),
      });
      const data = (await res.json()) as { transcript?: string; error?: string };
      if (!res.ok || !data.transcript) {
        showNotice(data.error || 'Could not transcribe recording right now.');
        return;
      }
      const updated = { ...savedRecNotice.item, transcript: data.transcript };
      setSavedRecNotice({ ...savedRecNotice, item: updated });
      onSaveRecording?.(updated);
    } catch {
      showNotice('Transcription service unavailable right now.');
    } finally {
      setTranscribingRec(false);
    }
  };

  const handleSummarizeRecording = async () => {
    if (!savedRecNotice || summarizingRec) return;
    if (!isPremium) {
      onOpenPremium?.();
      return;
    }
    const transcript = savedRecNotice.item.transcript;
    if (!transcript) {
      showNotice('First tap Transcribe to convert call audio to text.');
      return;
    }
    setSummarizingRec(true);
    try {
      const res = await apiFetch('/api/ai/summarize-call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transcript,
          peerName: savedRecNotice.item.peerName,
          durationSec: savedRecNotice.item.durationSec,
        }),
      });
      const data = (await res.json()) as { summary?: string; error?: string };
      if (!res.ok || !data.summary) {
        showNotice(data.error || 'Could not generate summary.');
        return;
      }
      const updated = { ...savedRecNotice.item, summary: data.summary };
      setSavedRecNotice({ ...savedRecNotice, item: updated });
      onSaveRecording?.(updated);
    } catch {
      showNotice('Summary service unavailable right now.');
    } finally {
      setSummarizingRec(false);
    }
  };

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
        speakAssistantText(
          aText,
          () => {
            setSpeaking(false);
            if (autoHandsFree && !muted) {
              // Hands-free prompt stays ready for next tap
            }
          },
          preferredLanguage,
          assistantVoice
        );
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
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          noiseSuppression: noiseCancel,
          echoCancellation: noiseCancel,
          autoGainControl: noiseCancel,
        },
      });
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
    if (callRecTimerRef.current) window.clearInterval(callRecTimerRef.current);
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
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
      <div className="relative z-10 pt-safe pt-6 pb-2 px-5 text-center space-y-1">
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowEncryptionInfo((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/15 text-white/85 cursor-pointer"
          >
            <Lock className="w-3 h-3 text-[#25D366]" />
            <span>
              {isAssistantCall
                ? 'AI Voice & Video Assistant'
                : isGroupCall
                  ? `E2E Group ${call.callType === 'video' ? 'Video' : 'Voice'}`
                  : `E2E Encrypted ${call.callType === 'video' ? 'Video' : 'Voice'}`}
            </span>
          </button>

          {isGhostCall && (
            <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30 font-semibold">
              <Crown className="w-3 h-3" />
              <span>Ghost Call</span>
            </span>
          )}

          {noiseCancel && call.status === 'connected' && (
            <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-[#25D366]/20 text-[#25D366] font-medium">
              <AudioLines className="w-3 h-3" />
              <span>Noise Cancel ON</span>
            </span>
          )}

          {recordingCall && (
            <span className="inline-flex items-center gap-1 text-[11px] px-2.5 py-0.5 rounded-full bg-red-600/80 text-white font-semibold tabular-nums animate-pulse">
              <Circle className="w-2.5 h-2.5 fill-white" />
              <span>REC {formatDuration(recordSec)}</span>
            </span>
          )}
        </div>

        {showEncryptionInfo && (
          <div className="max-w-xs mx-auto mt-1 p-2.5 rounded-xl bg-[#202C33]/95 border border-white/15 text-[11px] text-white/85 flex items-center gap-2 text-left">
            <ShieldCheck className="w-4 h-4 text-[#25D366] shrink-0" />
            <span>Audio & video streams are secured peer-to-peer with WebRTC DTLS-SRTP encryption.</span>
          </div>
        )}

        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">{peerName}</h2>
        <p className="text-xs sm:text-sm text-white/80 tabular-nums">
          {call.status === 'ringing'
            ? isOutgoing
              ? isAssistantCall
                ? 'Connecting AI Assistant...'
                : isGroupCall
                  ? `Ringing ${Math.max(1, groupMemberCount - 1)} members...`
                  : 'Ringing...'
              : isGroupCall
                ? `${call.callerName} started a group ${call.callType} call...`
                : `Incoming ${call.callType} call...`
            : call.status === 'connected'
              ? isAssistantCall
                ? speaking
                  ? `AI Speaking · ${formatDuration(elapsedSec)}`
                  : thinking
                    ? `AI Thinking · ${formatDuration(elapsedSec)}`
                    : listening
                      ? `Listening · ${formatDuration(elapsedSec)}`
                      : `Live · ${formatDuration(elapsedSec)}`
                : `${peerConnState} · ${formatDuration(elapsedSec)}`
              : 'Call ended'}
        </p>

        {/* Raised Hand Live Banner */}
        {(handRaised || peerHandRaised) && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/25 border border-amber-300/40 text-amber-200 text-xs font-semibold">
            <Hand className="w-3.5 h-3.5" />
            <span>
              {handRaised && peerHandRaised
                ? `You & ${peerName} raised hands`
                : handRaised
                  ? 'You raised your hand'
                  : `${peerName} raised hand`}
            </span>
          </div>
        )}

        {isAssistantCall && (
          <div className="pt-1 flex justify-center items-center gap-2 flex-wrap">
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
            <button
              type="button"
              onClick={() => setAutoHandsFree((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                autoHandsFree ? 'bg-[#00A884] text-white' : 'bg-white/10 text-white/75'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>AI Call Assistant {autoHandsFree ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Center Interactive Area */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center px-4 gap-3 overflow-y-auto">
        {floatingReaction && (
          <div className="pointer-events-none fixed top-28 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-black/75 border border-white/20 text-sm font-semibold flex items-center gap-2 animate-bounce">
            <span className="text-xl">{floatingReaction.emoji}</span>
            <span>{floatingReaction.who}</span>
          </div>
        )}

        {(call.callType === 'video' || screenSharing) && call.status === 'connected' ? (
          <div className="relative w-full max-w-xl h-[260px] sm:h-[360px] rounded-3xl overflow-hidden bg-[#182229] border border-white/10 flex flex-col items-center justify-center">
            {isAssistantCall ? (
              (cameraOn && cameraAvailable) || screenSharing ? (
                <video
                  ref={(el) => {
                    localVideoRef.current = el;
                    if (el && (screenStreamRef.current || streamRef.current)) {
                      el.srcObject = screenStreamRef.current || streamRef.current;
                    }
                  }}
                  autoPlay
                  muted
                  playsInline
                  style={{ filter: screenSharing ? 'none' : activeEffectCss }}
                  className={`absolute inset-0 w-full h-full object-cover ${
                    screenSharing || facingMode === 'environment' ? '' : 'scale-x-[-1]'
                  }`}
                />
              ) : (
                <div className="relative z-10 flex flex-col items-center justify-center p-4">
                  <Avatar src={peerAvatar} name={peerName} size="xl" />
                  <p className="mt-3 text-xs text-white/75">
                    {peerName} · Live AI Video Call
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
              {(cameraOn && cameraAvailable) || screenSharing ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  style={{ filter: screenSharing ? 'none' : activeEffectCss }}
                  className={`w-full h-full object-cover ${
                    screenSharing || facingMode === 'environment' ? '' : 'scale-x-[-1]'
                  }`}
                />
              ) : (
                <div className="text-center px-2">
                  <VideoOff className="w-5 h-5 mx-auto text-white/60 mb-1" />
                  <span className="text-[10px] text-white/60">
                    {cameraOn ? 'You' : 'Camera off'}
                  </span>
                </div>
              )}
              {screenSharing && (
                <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#00A884] text-[9px] font-bold">
                  SCREEN
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="p-2 rounded-full border border-white/15 bg-white/5">
            <Avatar src={peerAvatar} name={peerName} size="xl" />
          </div>
        )}

        {mediaNotice && (
          <div className="px-3.5 py-2 rounded-xl bg-amber-500/20 border border-amber-400/30 text-xs text-amber-200 text-center max-w-md">
            {mediaNotice}
          </div>
        )}

        {/* Saved Call Recording Card with Transcription & AI Summary */}
        {savedRecNotice && (
          <div className="w-full max-w-md p-3 rounded-2xl bg-[#202C33]/95 border border-white/15 space-y-2 text-left">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#25D366]">
                Recording Saved ({formatDuration(savedRecNotice.item.durationSec)})
              </div>
              <button
                type="button"
                onClick={() => setSavedRecNotice(null)}
                className="p-1 text-white/60 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <a
                href={savedRecNotice.downloadUrl}
                download={`mingle-call-${savedRecNotice.item.peerName.replace(/\s+/g, '_')}.webm`}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Audio</span>
              </a>
              <button
                type="button"
                disabled={transcribingRec}
                onClick={handleTranscribeRecording}
                className="px-2.5 py-1.5 rounded-lg bg-[#00A884] hover:bg-[#008F72] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {transcribingRec ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                <span>Transcribe</span>
              </button>
              <button
                type="button"
                disabled={summarizingRec}
                onClick={handleSummarizeRecording}
                className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {summarizingRec ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Crown className="w-3.5 h-3.5" />}
                <span>AI Summary</span>
              </button>
            </div>
            {savedRecNotice.item.transcript && (
              <div className="p-2 rounded-lg bg-black/25 text-[11px] text-white/90 max-h-20 overflow-y-auto">
                <strong className="text-[#25D366]">Transcript:</strong> {savedRecNotice.item.transcript}
              </div>
            )}
            {savedRecNotice.item.summary && (
              <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-400/25 text-[11px] text-amber-100 max-h-24 overflow-y-auto whitespace-pre-wrap">
                <strong className="text-amber-300">AI Summary:</strong> {savedRecNotice.item.summary}
              </div>
            )}
          </div>
        )}

        {/* Effects Picker Drawer */}
        {showEffectsBar && call.status === 'connected' && (
          <div className="w-full max-w-md p-2.5 rounded-2xl bg-[#202C33]/95 border border-white/15 flex items-center gap-1.5 overflow-x-auto">
            {VIDEO_EFFECTS.map((ef) => (
              <button
                key={ef.id}
                type="button"
                onClick={() => setVideoEffect(ef.id)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer ${
                  videoEffect === ef.id
                    ? 'bg-[#00A884] text-white'
                    : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                {ef.label}
              </button>
            ))}
            <button
              type="button"
              onClick={handleFlipCamera}
              className="px-3 py-1.5 rounded-full text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <SwitchCamera className="w-3.5 h-3.5" />
              <span>Flip</span>
            </button>
          </div>
        )}

        {/* Quick Reactions Bar */}
        {showReactionsBar && call.status === 'connected' && (
          <div className="p-2 rounded-full bg-[#202C33]/95 border border-white/15 flex items-center gap-1.5">
            {CALL_REACTIONS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => handleSendReaction(em)}
                className="w-9 h-9 rounded-full hover:bg-white/15 text-lg flex items-center justify-center cursor-pointer"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        {isAssistantCall && call.status === 'connected' && (
          <div className="w-full max-w-md space-y-2.5">
            <div className="p-3.5 rounded-2xl bg-[#202C33]/90 border border-white/10 space-y-1.5 text-left">
              {liveQuestion && (
                <p dir="auto" className="text-xs text-[#25D366] font-medium">
                  You asked: “{liveQuestion}”
                </p>
              )}
              <p dir="auto" className="text-xs sm:text-sm text-white/95 leading-relaxed max-h-28 overflow-y-auto">
                {thinking ? 'Thinking of the best answer...' : liveAnswer}
              </p>
            </div>

            <button
              type="button"
              disabled={muted || thinking}
              onClick={toggleVoiceQuestion}
              className={`w-full py-2.5 px-4 rounded-full font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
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
                  <span>Tap to Talk to AI</span>
                </>
              )}
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!typedQuestion.trim() || thinking) return;
                const q = typedQuestion.trim();
                setTypedQuestion('');
                void askAssistantInCall({ message: q });
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={typedQuestion}
                onChange={(e) => setTypedQuestion(e.target.value)}
                placeholder="Or type to talk with AI..."
                className="flex-1 px-4 py-2 rounded-full bg-white/10 text-xs sm:text-sm text-white placeholder:text-white/50 focus:outline-none focus:ring-1 focus:ring-[#00A884]"
              />
              <button
                type="submit"
                disabled={!typedQuestion.trim() || thinking}
                className="w-9 h-9 rounded-full bg-[#00A884] disabled:opacity-40 flex items-center justify-center cursor-pointer"
                aria-label="Ask typed question"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="relative z-10 pb-6 pb-safe pt-2 px-4 space-y-2">
        {call.status === 'ringing' && !isOutgoing ? (
          <div className="max-w-xs mx-auto flex items-center justify-around py-2">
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
          <div className="max-w-md mx-auto space-y-2">
            {/* Extra Pro Call Toolbar: Noise Cancel, Screen Share, Effects, Hand Raise, Reactions, Record */}
            {call.status === 'connected' && (
              <div className="grid grid-cols-6 gap-1.5 bg-[#182229]/90 backdrop-blur-md rounded-2xl p-2 border border-white/10">
                <button
                  type="button"
                  onClick={handleToggleNoiseCancellation}
                  className={`py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                    noiseCancel ? 'bg-[#00A884]/25 text-[#25D366]' : 'text-white/70 hover:bg-white/10'
                  }`}
                  title="Voice / Noise Cancellation"
                >
                  <AudioLines className="w-4 h-4" />
                  <span>Noise</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleScreenShare}
                  className={`py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                    screenSharing ? 'bg-[#00A884] text-white' : 'text-white/70 hover:bg-white/10'
                  }`}
                  title="Share Screen"
                >
                  {screenSharing ? <MonitorOff className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowReactionsBar(false);
                    setShowEffectsBar((v) => !v);
                  }}
                  className={`py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                    showEffectsBar || videoEffect !== 'none'
                      ? 'bg-[#00A884]/25 text-[#25D366]'
                      : 'text-white/70 hover:bg-white/10'
                  }`}
                  title="Video Effects & Filters"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Effects</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleHandRaise}
                  className={`py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                    handRaised ? 'bg-amber-400 text-[#111B21]' : 'text-white/70 hover:bg-white/10'
                  }`}
                  title="Raise Hand"
                >
                  <Hand className="w-4 h-4" />
                  <span>Hand</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowEffectsBar(false);
                    setShowReactionsBar((v) => !v);
                  }}
                  className={`py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                    showReactionsBar ? 'bg-[#00A884]/25 text-[#25D366]' : 'text-white/70 hover:bg-white/10'
                  }`}
                  title="Reactions"
                >
                  <Smile className="w-4 h-4" />
                  <span>React</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleCallRecording}
                  className={`py-1.5 rounded-xl flex flex-col items-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                    recordingCall ? 'bg-red-600 text-white' : 'text-white/70 hover:bg-white/10'
                  }`}
                  title="Record Call"
                >
                  <Circle className={`w-4 h-4 ${recordingCall ? 'fill-white' : ''}`} />
                  <span>{recordingCall ? 'Stop' : 'Rec'}</span>
                </button>
              </div>
            )}

            {/* Main Call Action Bar */}
            <div className="bg-[#202C33]/95 backdrop-blur-md rounded-3xl px-5 py-3 flex items-center justify-between border border-white/10 shadow-xl">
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
          </div>
        )}
      </div>
    </div>
  );
};
