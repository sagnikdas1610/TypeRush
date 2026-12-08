import { useState, type FormEvent } from 'react';
import { UpdateProfileSchema, type PlayerProfile } from '@shared/index';
import { Button, Input, Modal } from '@/components/common';

interface EditProfileModalProps {
  open: boolean;
  user: PlayerProfile;
  onClose: () => void;
  onSave: (displayName: string) => Promise<void>;
}

function EditProfileForm({
  user,
  onClose,
  onSave,
}: Omit<EditProfileModalProps, 'open'>) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [error, setError] = useState<string | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = UpdateProfileSchema.safeParse({ displayName });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid display name.');
      return;
    }

    setError(undefined);
    setSaving(true);
    try {
      await onSave(parsed.data.displayName ?? displayName.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      <Input
        label="Display Name"
        value={displayName}
        onChange={(e) => setDisplayName(e.target.value)}
        placeholder="Enter 2–40 characters"
        hint="Visible on the global leaderboard and shared receipts."
        error={error}
        maxLength={40}
        disabled={saving}
      />

      <Input
        label="Google Email"
        value={user.email}
        disabled
        hint="Managed by your Google account and never shown publicly."
      />

      <div className="pt-2 flex items-center justify-end gap-2.5">
        <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="sm" loading={saving}>
          Save Changes
        </Button>
      </div>
    </form>
  );
}

export function EditProfileModal({ open, user, onClose, onSave }: EditProfileModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit Player Profile"
      description="Customize your public display name shown on receipts and the global leaderboard."
    >
      {open ? (
        <EditProfileForm key={user.displayName} user={user} onClose={onClose} onSave={onSave} />
      ) : null}
    </Modal>
  );
}
