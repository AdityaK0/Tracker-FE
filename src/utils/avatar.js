import { BASE_URL } from '../api/client';

// Uploaded avatars are stored as a server path ("uploads/profile/x.png"); Google sign-in
// stores the full picture URL ("https://lh3.googleusercontent.com/..."). Handle both.
export function avatarSrc(path) {
  if (!path) return null;
  return /^https?:\/\//i.test(path) ? path : `${BASE_URL}/${path.replace(/^\/+/, '')}`;
}
