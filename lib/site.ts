export const site = {
  name: '854sw',
  author: '안상봉',
  description: '만들고, 배우고, 기록합니다. 안상봉의 개발과 생각을 담은 작은 작업실.',
  url: process.env.SITE_URL ?? 'https://854sw.kr',
};
// Preview is available only in local development without a configured CMS.
export const isPreview = process.env.NODE_ENV === 'development' && !process.env.PHCMS_API_BASE_URL;
