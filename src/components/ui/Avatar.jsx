import { publicUrl } from '../../features/media/api/mediaApi.js'
import { initialsOf } from '../../lib/format.js'

// Shows the profile picture, or initials when there is none.
export default function Avatar({ name, path, version, size = 40 }) {
  const url = publicUrl('avatars', path, version)
  const style = { width: size, height: size, fontSize: size / 2.5 }
  if (url) return <img src={url} alt="" style={style} className="shrink-0 rounded-full object-cover" />
  return (
    <span aria-hidden="true" style={style} className="flex shrink-0 items-center justify-center rounded-full bg-primary-tint font-bold text-primary">
      {initialsOf(name)}
    </span>
  )
}
