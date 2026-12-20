import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import Avatar from '../../../components/ui/Avatar.jsx'
import Button from '../../../components/ui/Button.jsx'
import Alert from '../../../components/feedback/Alert.jsx'
import { friendlyDbError } from '../../../lib/dbErrors.js'
import { processAvatar, validateImageFile } from '../../../lib/imageProcessing.js'
import { removeAvatar, saveAvatar } from '../api/profileApi.js'

// Change or remove the profile picture. The browser crops it to a small square before upload.
export default function AvatarUpload({ profile }) {
  const queryClient = useQueryClient()
  const [error, setError] = useState('')
  const [confirmRemove, setConfirmRemove] = useState(false)

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['my-profile'] })
    queryClient.invalidateQueries({ queryKey: ['farmer-profile'] })
  }
  const upload = useMutation({
    mutationFn: async (file) => saveAvatar(profile.id, await processAvatar(file)),
    onSuccess: refresh,
    onError: (e) => setError(friendlyDbError(e)),
  })
  const remove = useMutation({
    mutationFn: () => removeAvatar(profile.id),
    onSuccess: () => {
      setConfirmRemove(false)
      refresh()
    },
    onError: (e) => setError(friendlyDbError(e)),
  })

  function onPick(event) {
    setError('')
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const problem = validateImageFile(file)
    if (problem) return setError(problem)
    upload.mutate(file)
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-4">
        <Avatar name={profile.full_name} path={profile.avatar_path} version={profile.updated_at} size={72} />
        <div className="flex flex-col gap-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-primary px-4 text-sm font-medium text-primary focus-within:outline-2">
            {upload.isPending ? 'Uploading...' : 'Change picture'}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={onPick} disabled={upload.isPending} />
          </label>
          {profile.avatar_path &&
            (confirmRemove ? (
              <Button variant="secondary" onClick={() => remove.mutate()} disabled={remove.isPending}>
                Confirm remove
              </Button>
            ) : (
              <button type="button" onClick={() => setConfirmRemove(true)} className="min-h-11 text-left text-sm text-danger underline">
                Remove picture
              </button>
            ))}
        </div>
      </div>
      <p className="text-xs text-muted">Anyone who has the picture address can open it. Farmer pictures appear on public farmer cards.</p>
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  )
}
