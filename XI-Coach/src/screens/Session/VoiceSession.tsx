import { useEffect, useRef } from 'react'
import { ConversationProvider, useConversation } from '@elevenlabs/react'
import type { OrbStatus } from '@/components/VoiceOrb'
import { requestConversation } from '@/lib/patient'
import { SUPERVISOR_API } from '@/lib/supervisor'
import type { Role } from '@/types'

export interface VoiceControls {
  end: () => void
  send: (text: string) => void
  adjust: (instruction: string) => void
}

interface VoiceSessionProps {
  agentId?: string
  scenarioId?: string
  mode: 'voice' | 'text'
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
    <ConversationProvider
      isMuted={props.mode === 'voice' ? props.muted : undefined}
      onMutedChange={props.onMutedChange}
    >
      <VoiceInner {...props} />
    </ConversationProvider>
  )
}

function VoiceInner({
  agentId,
  scenarioId,
  mode,
  onTurn,
  onOrbStatus,
  onConnection,
  onControls,
  onFail,
}: VoiceSessionProps) {
  const failedRef = useRef(false)

  const conversation = useConversation({
    onMessage: ({ role, message }) => {
      if (!message || (mode === 'text' && role === 'user')) return
      onTurn(role === 'user' ? 'therapist' : 'patient', message)
      if (mode === 'text') onOrbStatus('listening')
    },
    onError: () => {
      if (failedRef.current) return
      failedRef.current = true
      onFail()
    },
  })

  const { status, isSpeaking, startSession, endSession, sendUserMessage, sendContextualUpdate } = conversation

  // Reflect SDK connection + speaking state onto the mood orb.
  useEffect(() => {
    onConnection(status)
    if (status === 'connecting') onOrbStatus('thinking')
    else if (status !== 'connected') onOrbStatus('disconnected')
    else onOrbStatus(isSpeaking ? 'speaking' : 'listening')
  }, [status, isSpeaking, onConnection, onOrbStatus])

  // Keep the session screen in control of the conversation.
  useEffect(() => {
    onControls({ end: endSession, send: sendUserMessage, adjust: sendContextualUpdate })
  }, [onControls, endSession, sendUserMessage, sendContextualUpdate])

  useEffect(() => {
    const request = new AbortController()
    const { signal } = request

    async function connect() {
      try {
        if (scenarioId) {
          const access = await requestConversation(scenarioId, mode, signal)
          if (signal.aborted) return
          const options = { dynamicVariables: access.dynamic_variables, stripAudioTags: true }
          if (access.connection_type === 'webrtc') {
            startSession({ ...options, conversationToken: access.conversation_token, connectionType: 'webrtc' })
          } else {
            startSession({
              ...options,
              signedUrl: access.signed_url,
              connectionType: 'websocket',
              textOnly: true,
              overrides: { conversation: { textOnly: true } },
            })
          }
          return
        }

        if (!agentId) throw new Error('No patient agent configured')
        const res = await fetch(`${SUPERVISOR_API}/elevenlabs/token?agent_id=${encodeURIComponent(agentId)}`, {
          signal,
        }).catch(() => null)
        if (signal.aborted) return
        if (res?.ok) {
          const data = (await res.json()) as Record<string, string | undefined>
          if (signal.aborted) return
          const signedUrl = data.signed_url ?? data.signedUrl
          const token = data.token ?? data.conversation_token ?? data.conversationToken
          if (signedUrl) {
            startSession({ signedUrl })
            return
          }
          if (token) {
            startSession({ conversationToken: token, connectionType: 'webrtc' })
            return
          }
        }
        startSession({ agentId })
      } catch {
        if (!signal.aborted && !failedRef.current) {
          failedRef.current = true
          onFail()
        }
      }
    }
    void connect()
    return () => {
      request.abort()
      endSession()
    }
  }, [agentId, scenarioId, mode, startSession, endSession, onFail])

  return null
}
