export default {
  proxy: {
    '/smapshot-data': {
      target: 'https://smapshot.heig-vd.ch',
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/smapshot-data/, '/api/v1/data'),
    },
  },
};
