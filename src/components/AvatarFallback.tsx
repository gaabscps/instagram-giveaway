import { avatarSrc, getInitials, avatarColor } from '../lib/utils.ts'

interface Props {
  avatarPath: string | null
  username: string
  size?: number
}

export default function AvatarFallback({ avatarPath, username, size = 40 }: Props) {
  const src = avatarSrc(avatarPath)
  const style = { width: size, height: size, minWidth: size }

  if (src) {
    return (
      <img
        src={src}
        alt={username}
        style={style}
        className="rounded-full border border-white/15 object-cover"
        onError={(e) => {
          // fallback to initials on broken img
          (e.target as HTMLImageElement).style.display = 'none'
        }}
      />
    )
  }

  return (
    <div
      style={style}
      className={`flex select-none items-center justify-center rounded-full border border-white/15 text-sm font-black text-white ${avatarColor(username)}`}
    >
      {getInitials(username)}
    </div>
  )
}
