import { useEffect, useRef } from 'react'
import { ConversationProvider, useConversation } from '@elevenlabs/react'
import type { OrbStatus } from '@/components/VoiceOrb'
import type { Role } from '@/types'

export interface VoiceControls {
  end: () => void
}

interface VoiceSessionProps {
  agentId: string
  muted: boolean
  onMutedChange: (muted: boolean) => void
  onTurn: (role: Role, text: string) => void
  onOrbStatus: (status: OrbStatus) => void
  onConnection: (status: string) => void
  onControls: (controls: VoiceControls) => void
  onFail: () => void
}

/**
 * Live voice conversation via the ElevenLabs React SDK. Must live inside a
 * ConversationProvider, so we wrap it here and keep the hook usage in an inner
 * component. It reports transcript turns, orb status and connection state up to
 * the Session; on any connection failure it calls onFail so Session can fall
 * back to text mode.
 */
export function VoiceSession(props: VoiceSessionProps) {
  return (
    <ConversationProvider isMuted={props.muted} onMutedChange={props.onMutedChange}>
      <VoiceInner {...props} />
    </ConversationProvider>
  )
}

function VoiceInner({
  agentId,
  onTurn,
  onOrbStatus,
  onConnection,
  onControls,
  onFail,
}: VoiceSessionProps) {
  const failedRef = useRef(false)

  const conversation = useConversation({
    onMessage: ({ source, message }) => {
      if (!message) return
      onTurn(source === 'user' ? 'therapist' : 'patient', message)
    },
    onError: () => {
      if (failedRef.current) return
      failedRef.current = true
      onFail()
    },
  })

  const { status, isSpeaking, startSession, endSession } = conversation

  // Reflect SDK connection + speaking state onto the mood orb.
  useEffect(() => {
    onConnection(status)
    if (status === 'connecting') onOrbStatus('thinking')
    else if (status !== 'connected') onOrbStatus('disconnected')
    else onOrbStatus(isSpeaking ? 'speaking' : 'listening')
  }, [status, isSpeaking, onConnection, onOrbStatus])

  // Expose endSession so the Session's single End button can stop the call.
  useEffect(() => {
    onControls({ end: () => safeEnd() })
    function safeEnd() {
      try {
        endSession()
      } catch {
        /* already closed */
      }
    }
  }, [onControls, endSession])

  // Start the session once on mount. Prefer a token from the backend; fall
  // back to a direct (public) agent connection, then to text mode on failure.
  useEffect(() => {
    let cancelled = false
    async function connect() {
      let started = false
      try {
        const res = await fetch(`/api/elevenlabs/token?agent_id=${encodeURIComponent(agentId)}`)
        if (res.ok) {
          const data = (await res.json()) as Record<string, string | undefined>
          const signedUrl = data.signed_url ?? data.signedUrl
          const token = data.token ?? data.conversation_token ?? data.conversationToken
          if (signedUrl) {
            startSession({ signedUrl })
            started = true
          } else if (token) {
            startSession({ conversationToken: token, connectionType: 'webrtc' })
            started = true
          }
        }
      } catch {
        /* no token endpoint — fall through to public agent */
      }
      if (cancelled) return
      try {
        if (!started) startSession({ agentId })
      } catch {
        if (!failedRef.current) {
          failedRef.current = true
          onFail()
        }
      }
    }
    void connect()
    return () => {
      cancelled = true
      try {
        endSession()
      } catch {
        /* ignore */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId])

  return null
}
