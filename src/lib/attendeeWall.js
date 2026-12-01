import {STATIC_PREVIEW} from './deployment.js';
import {sampleWall} from './sampleWall.js';
export async function request(url, options) {
  if(STATIC_PREVIEW)throw new Error("Submissions and moderation are not connected in this frontend preview.");
  const response = await fetch(url, { cache: "no-store", ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "The wall is unavailable. Please try again.");
  return data;
}
const readPhoto = blob => new Promise((resolve, reject) => {
  const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(blob);
});
export async function addToAttendeeWall({ id, blob, name }) {
  // Reuse this token when retrying an upload whose response was lost.
  const key = `wall-token-${id}`;
  let token = sessionStorage.getItem(key);
  if (!token) { token = crypto.randomUUID(); sessionStorage.setItem(key, token); }
  const thumbnail = await wallThumbnail(blob);
  return request("/api/attendees", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, name, image: await readPhoto(blob), thumbnail, token }) });
}
export const getPublicWall = options => STATIC_PREVIEW ? Promise.resolve({photos:sampleWall()}) : request("/api/attendees", options);
export const listAttendeePhotos = async () => (await getPublicWall()).photos;
export const countAttendeePhotos = async () => (await listAttendeePhotos()).length;
export const removeFromAttendeeWall = ({ id, token }) => request(`/api/attendees/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });

async function wallThumbnail(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    await new Promise((resolve,reject) => { image.onload=resolve;image.onerror=reject;image.src=url; });
    const canvas=document.createElement('canvas');canvas.width=360;canvas.height=Math.round(image.naturalHeight*360/image.naturalWidth);
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/jpeg',.76);
  } finally { URL.revokeObjectURL(url); }
}
