const player = document.getElementById('player');
let revoked = false;
const revoke = () => {
  revoked = true;
  document.title = 'Cosmic App';
  player.hidden = true;
};
window.addEventListener('cosmic-account-logged-out', revoke);
window.addEventListener('cosmic-account-changed', revoke);
window.addEventListener('storage', event => {
  if (event.key === 'cosmicCloudAccountV1' || event.key === null) revoke();
});

const allowed = await window.CosmicOwnerApps?.getCloudGaming();
if (allowed && !revoked) {
  document.title = 'Cosmic Cloud Gaming';
  player.hidden = false;
}
