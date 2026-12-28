import { useState, useRef, useEffect } from 'react'

function App() {
  const [webhookUrl, setWebhookUrl] = useState('')
  const [messageContent, setMessageContent] = useState('')
  const [username, setUsername] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [delay, setDelay] = useState(100)
  const [randomString, setRandomString] = useState(false)

  const [isSpamming, setIsSpamming] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [sentCount, setSentCount] = useState(0)
  const [errorCount, setErrorCount] = useState(0)
  const [rateLimitCount, setRateLimitCount] = useState(0)

  const spamIntervalRef = useRef(null)

  const sendMessage = async () => {
    if (isPaused) return

    if (!webhookUrl.trim()) {
      alert('webhook url is required.')
      stopSpam()
      return
    }

    let content = messageContent
    if (randomString) {
      content += ` | ${Math.random().toString(36).substring(7)}`
    }

    const payload = {
      content: content,
      username: username.trim() || null,
      avatar_url: avatarUrl.trim() || null,
    }

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })

      if (response.ok) {
        setSentCount((prev) => prev + 1)
      } else if (response.status === 429) {
        setRateLimitCount((prev) => prev + 1)
        const data = await response.json()
        const retryAfter = data.retry_after * 1000
        setIsPaused(true)
        setTimeout(() => {
          setIsPaused(false)
        }, retryAfter)
      } else {
        setErrorCount((prev) => prev + 1)
      }
    } catch (error) {
      setErrorCount((prev) => prev + 1)
    }
  }

  const startSpam = () => {
    if (isSpamming) return

    setIsSpamming(true)
    setIsPaused(false)
    const delayMs = parseInt(delay) || 100
    spamIntervalRef.current = setInterval(sendMessage, delayMs)
  }

  const stopSpam = () => {
    setIsSpamming(false)
    setIsPaused(false)
    if (spamIntervalRef.current) {
      clearInterval(spamIntervalRef.current)
      spamIntervalRef.current = null
    }
  }

  const pauseSpam = () => {
    if (!isSpamming || isPaused) return
    setIsPaused(true)
  }

  const resumeSpam = () => {
    if (!isSpamming || !isPaused) return
    setIsPaused(false)
  }

  useEffect(() => {
    return () => {
      if (spamIntervalRef.current) {
        clearInterval(spamIntervalRef.current)
      }
    }
  }, [])

  return (
    <div className="min-h-screen bg-black flex items-center justify-center p-8">
      <div className="w-full max-w-2xl bg-[#1a1a1a] rounded-lg p-8 shadow-lg border-l-4 border-[#ffcc00]">
        <h1 className="text-center text-[#ffcc00] text-4xl font-bold mb-8">
          <span className="text-white">rynzen's</span> Webhook Spammer
        </h1>

        <div className="mb-6">
          <label htmlFor="webhookUrl" className="block mb-2 font-bold text-[#ffcc00]">
            Webhook URL
          </label>
          <input
            type="url"
            id="webhookUrl"
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            placeholder="enter your discord webhook url"
            className="w-full p-3 bg-[#36393f] border border-[#40444b] rounded text-[#e0e0e0] focus:outline-none focus:border-[#ffcc00]"
          />
        </div>

        <div className="mb-6">
          <label htmlFor="messageContent" className="block mb-2 font-bold text-[#ffcc00]">
            Message
          </label>
          <textarea
            id="messageContent"
            value={messageContent}
            onChange={(e) => setMessageContent(e.target.value)}
            placeholder="what do you want to spam?"
            rows={4}
            className="w-full p-3 bg-[#36393f] border border-[#40444b] rounded text-[#e0e0e0] resize-y focus:outline-none focus:border-[#ffcc00]"
          />
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6">
          <div>
            <label htmlFor="username" className="block mb-2 font-bold text-[#ffcc00]">
              Username (Optional)
            </label>
            <input
              type="text"
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="leave empty for default"
              className="w-full p-3 bg-[#36393f] border border-[#40444b] rounded text-[#e0e0e0] focus:outline-none focus:border-[#ffcc00]"
            />
          </div>
          <div>
            <label htmlFor="avatarUrl" className="block mb-2 font-bold text-[#ffcc00]">
              Avatar URL (Optional)
            </label>
            <input
              type="url"
              id="avatarUrl"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="leave empty for default"
              className="w-full p-3 bg-[#36393f] border border-[#40444b] rounded text-[#e0e0e0] focus:outline-none focus:border-[#ffcc00]"
            />
          </div>
          <div>
            <label htmlFor="delay" className="block mb-2 font-bold text-[#ffcc00]">
              Delay (ms)
            </label>
            <input
              type="number"
              id="delay"
              value={delay}
              onChange={(e) => setDelay(e.target.value)}
              min="0"
              className="w-full p-3 bg-[#36393f] border border-[#40444b] rounded text-[#e0e0e0] focus:outline-none focus:border-[#ffcc00]"
            />
          </div>
          <div className="flex items-center gap-4 pt-6">
            <label className="flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={randomString}
                onChange={(e) => setRandomString(e.target.checked)}
                className="mr-2 accent-[#ffcc00]"
              />
              <span className="text-[#e0e0e0]">Append Random String</span>
            </label>
          </div>
        </div>

        <div className="flex justify-center gap-4 mt-8">
          <button
            onClick={startSpam}
            disabled={isSpamming}
            className="px-6 py-3 bg-[#43b581] text-white font-bold rounded hover:bg-[#3aa873] transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Start
          </button>
          <button
            onClick={isSpamming && !isPaused ? pauseSpam : stopSpam}
            disabled={!isSpamming}
            className="px-6 py-3 bg-[#f04747] text-white font-bold rounded hover:bg-[#d84040] transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSpamming && !isPaused ? 'Pause' : 'Stop'}
          </button>
          <button
            onClick={resumeSpam}
            disabled={!isSpamming || !isPaused}
            className="px-6 py-3 bg-[#faa61a] text-white font-bold rounded hover:bg-[#e69818] transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Resume
          </button>
        </div>

        <div className="flex justify-around mt-8">
          <div className="bg-[#36393f] p-4 rounded text-center min-w-[100px]">
            <div className="text-[#ffcc00] font-bold text-2xl">{sentCount}</div>
            <div className="text-[#e0e0e0] text-sm">Sent</div>
          </div>
          <div className="bg-[#36393f] p-4 rounded text-center min-w-[100px]">
            <div className="text-[#f04747] font-bold text-2xl">{errorCount}</div>
            <div className="text-[#e0e0e0] text-sm">Errors</div>
          </div>
          <div className="bg-[#36393f] p-4 rounded text-center min-w-[100px]">
            <div className="text-[#faa61a] font-bold text-2xl">{rateLimitCount}</div>
            <div className="text-[#e0e0e0] text-sm">Rate Limited</div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default App
