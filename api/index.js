let appPromise = null;

function loadApp() {
  if (!appPromise) {
    appPromise = import('../server/src/serverless.js')
      .then(({ getServerlessApp }) => getServerlessApp())
      .catch((err) => {
        appPromise = null;
        throw err;
      });
  }
  return appPromise;
}

module.exports = async function handler(req, res) {
  const app = await loadApp();
  return app(req, res);
};
