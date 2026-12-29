import type { CollectionDef } from './course-taxonomy';

export interface CollectionMergePatch {
  slug: string;
  title?: string;
  subtitle?: string;
  ageTracks?: string[];
  prependMediaIds?: string[];
  appendMediaIds?: string[];
}

export const CURATED_MERGE_PATCHES: CollectionMergePatch[] = [
  {
    slug: 'pinkfong',
    title: '碰碰狐 Pinkfong 全集',
    subtitle: '全集 322 课 + 字母、拼读、好习惯、形状与恐龙主题包',
    prependMediaIds: ['54682502'],
  },
  {
    slug: 'peppa-pig',
    title: 'Peppa Pig 小猪佩奇 S1–S7',
    subtitle: 'S1–S4 音图视全能季 + S5–S7 动画进阶，全 7 季收齐',
    appendMediaIds: ['54758276', '54758269', '54758272'],
  },
  {
    slug: 'yakka-dee-anim',
    title: 'Yakka Dee 亚克迪动画 S1–S5',
    subtitle: 'BBC 开口神作，含 S1–S5 全季与特别版',
    appendMediaIds: ['54682449', '54682446', '54682445'],
  },
  {
    slug: 'little-fox-1',
    title: 'Little Fox 分级动画 1–9',
    subtitle: '9 级完整连载动画绘本，含 The Big Green Forest 精讲联动',
    ageTracks: ['4-5岁', '5-6岁', '6-9岁', '9-12岁'],
    appendMediaIds: ['54683231', '54683119', '54683155', '54683128', '54683165', '54683112', '54683005', '54684303'],
  },
  {
    slug: 'heinemann',
    title: '海尼曼 Heinemann GK–G2',
    subtitle: '零基础到自主阅读开口神器，全套点读+测评',
    ageTracks: ['3-4岁', '4-5岁', '5-6岁', '6-9岁'],
    appendMediaIds: ['54732217'],
  },
  {
    slug: 'raz',
    title: 'RAZ 分级阅读 aa–Z2',
    subtitle: '29 级 2,680 课全套拉通，科普与故事均衡进阶',
    ageTracks: ['3-4岁', '4-5岁', '5-6岁', '6-9岁', '9-12岁'],
    appendMediaIds: [
      '58535659', '58535665', '58535662', '58535673', '58535681', '58535688', '58535694', '58535697',
      '58535702', '58535704', '58535708', '58535709', '58535746', '58535750', '58535757', '58535761',
      '58535763', '58535764', '58535767', '58535768', '58535769', '58535770', '58535772',
    ],
  },
  {
    slug: 'oxford-tree',
    title: '牛津阅读树蓝标 1–9 级',
    subtitle: 'Biff & Chip 经典故事主线 1–9 级 + DD 拓展共 19 册',
    ageTracks: ['4-5岁', '5-6岁', '6-9岁'],
    appendMediaIds: [
      '54727796', '54727799', '54727795', '54727803', '54727806', '54727800',
      '54727782', '54727785', '54727775', '54727780',
    ],
  },
  {
    slug: 'red-rocket',
    title: '红火箭全套 21 级',
    subtitle: 'Foundation 至 Fluency L4，故事与非虚构配对平滑升级',
    ageTracks: ['3-4岁', '4-5岁', '5-6岁', '6-9岁'],
    appendMediaIds: [
      '54726310', '54725027', '54724668', '54724001', '54724089', '54722698',
      '54746446', '54746450', '54746444', '54746442', '54746440', '54746437', '54746435', '54746434',
    ],
  },
  {
    slug: 'first-little-readers',
    title: '学乐小薄本 A–F',
    subtitle: '每页一句话、画风可爱，覆盖 A–F 六级自主指读',
    appendMediaIds: ['54722245'],
  },
  {
    slug: 'classic-booklists',
    title: '廖彩杏 & 吴敏兰经典书单',
    subtitle: '廖彩杏 1–49 周核心韵文绘本 + 吴敏兰精选大师绘本',
    appendMediaIds: ['54730646', '54730654', '54730630', '54730627'],
  },
  {
    slug: 'preschool-science',
    title: '实景科普绘本进阶',
    subtitle: '学乐 Guided Science A–F + 国家地理儿童百科入门至提高',
    ageTracks: ['4-5岁', '5-6岁', '6-9岁'],
    appendMediaIds: ['54726708', '54731627', '54729699'],
  },
  {
    slug: 'bridge-readers',
    title: 'I Can Read & 兰登分级',
    subtitle: '饼干狗/皮特猫/啪嗒猫/青蛙与蟾蜍 + 兰登 1–5 + 小猪小象',
    ageTracks: ['5-6岁', '6-9岁'],
    appendMediaIds: [
      '54728209', '54723192', '54727253', '54723449', '54723653',
      '54732267', '54730681', '54723406', '54723432',
    ],
  },
];

export const CURATED_EXTRA_MERGE_PATCHES: CollectionMergePatch[] = [
  {
    slug: 'phonics-kids',
    title: '蒲公英唱跳拼读 1A–6B',
    subtitle: 'Phonics Kids 1A–6B 完整唱跳拼读系列，含音视与绘本',
    ageTracks: ['3-4岁', '4-5岁', '5-6岁', '6-9岁'],
    appendMediaIds: ['54732210', '54732028', '54731748', '54731743', '54731460', '54731245'],
  },
  {
    slug: 'decodable-readers',
    title: '解码巩固三件套',
    subtitle: 'ORT Phonics 1–6 + 学乐解码 A–D + 丽声自然拼读 1–5',
    ageTracks: ['5-6岁', '6-9岁'],
    appendMediaIds: ['54723950', '54723855', '54727947', '54727975'],
  },
  {
    slug: 'sight-words',
    title: '高频词双组合',
    subtitle: 'Sight Word Kids 1A–5B + Nonfiction Sight Word A–D',
    ageTracks: ['4-5岁', '5-6岁', '6-9岁'],
    appendMediaIds: ['54733072', '54733043', '54733014', '54729840', '54725757', '54725749'],
  },
];

export const CURATED_NEW_COLLECTIONS: CollectionDef[] = [
  // animations 增量
  {
    slug: 'twirlywoos', sectionSlug: 'animations', datasetView: 'curated',
    title: '趣趣知知鸟 S1–S4', subtitle: 'BBC 低龄概念启蒙动画，慢速重复高频日常动作词',
    role: 'optional', ageTracks: ['3-4岁', '4-5岁'],
    mediaIds: ['54682470', '54682467', '54682466', '54682462'], sortOrder: 6,
  },
  {
    slug: 'numberblocks', sectionSlug: 'animations', datasetView: 'curated',
    title: '数字积木 Numberblocks S1–S7', subtitle: 'BBC 爆款数学英语启蒙动画，全 7 季 150 集',
    role: 'core', ageTracks: ['3-4岁', '4-5岁', '5-6岁', '6-9岁'],
    mediaIds: ['57665086', '57665087', '57665088', '57665084', '57665082', '67341484', '67341483'], sortOrder: 7,
  },
  {
    slug: 'little-bear', sectionSlug: 'animations', datasetView: 'curated',
    title: 'Little Bear 小熊 S1–S5', subtitle: '画风温柔、语速适中，适合睡前与日常故事磨耳朵',
    role: 'optional', ageTracks: ['4-5岁', '5-6岁', '6-9岁'],
    mediaIds: ['60550505', '60550503', '60550502', '60550500', '60550501'], sortOrder: 8,
  },
  {
    slug: 'guess-how-much', sectionSlug: 'animations', datasetView: 'curated',
    title: '猜猜我有多爱你 S1–S3', subtitle: '经典温情绘本同名动画，纯正舒缓英音',
    role: 'optional', ageTracks: ['3-4岁', '4-5岁', '5-6岁'],
    mediaIds: ['54733520', '54733515', '54733518'], sortOrder: 9,
  },
  {
    slug: 'magic-school-bus', sectionSlug: 'animations', datasetView: 'curated',
    title: '神奇校车全集', subtitle: '52 集经典科学探险动画，高阶科普听力输入神器',
    role: 'core', ageTracks: ['6-9岁', '9-12岁'],
    mediaIds: ['54732063'], sortOrder: 10,
  },
  // textbooks 增量
  {
    slug: 'kids-box', sectionSlug: 'textbooks', datasetView: 'curated',
    title: "剑桥 Kid's Box 新版", subtitle: '剑桥少儿英语考级主力教材 Starter 与 1–6 级',
    role: 'core', ageTracks: ['6-9岁', '9-12岁'],
    mediaIds: ['54740137', '54740118', '54740120', '54740122', '54740123', '54740125', '54740126'], sortOrder: 3,
  },
  {
    slug: 'power-up', sectionSlug: 'textbooks', datasetView: 'curated',
    title: '剑桥 Power Up 二版', subtitle: '剑桥综合素养新标杆 Start 与 1–6 级，含精装进阶',
    role: 'core', ageTracks: ['6-9岁', '9-12岁'],
    mediaIds: ['84836080', '84836074', '84836073', '84836079', '84836077', '79557544', '79557550'], sortOrder: 4,
  },
  {
    slug: 'oxford-discover', sectionSlug: 'textbooks', datasetView: 'curated',
    title: '牛津 Oxford Discover 二版', subtitle: '牛津高阶思辨主课 Foundation 与 1–6 级完整套系',
    role: 'core', ageTracks: ['6-9岁', '9-12岁'],
    mediaIds: ['70606956', '54723906', '54723838', '54724121', '54683328', '54683330', '54683323'], sortOrder: 5,
  },
];

export const CHAPTER_COLLECTIONS: CollectionDef[] = [
  {
    slug: 'bridge-hits', sectionSlug: 'chapters', datasetView: 'curated',
    title: '爆款桥梁书精选', subtitle: '苍蝇小子/苏斯博士/亨利与马奇/坏蛋联盟 1–9/小猪梅西',
    role: 'core', ageTracks: ['6-9岁', '9-12岁'],
    mediaIds: [
      '54728520', '54728006', '54725778',
      '58836583', '58836569', '58836561', '74436434', '74436445', '74436510', '74436509', '74436492', '74436432',
      '54729607',
    ], sortOrder: 1,
  },
  {
    slug: 'magic-tree-house', sectionSlug: 'chapters', datasetView: 'curated',
    title: '神奇树屋 & Dog Man', subtitle: '神奇树屋全集 709 课 + Dog Man 1–13 爆笑漫画',
    role: 'core', ageTracks: ['6-9岁', '9-12岁'],
    mediaIds: ['54682367', '54685400'], sortOrder: 2,
  },
  {
    slug: 'my-weird-school', sectionSlug: 'chapters', datasetView: 'curated',
    title: '疯狂学校 1–5', subtitle: 'My Weird School 1–5 全系列 761 章校园幽默初章',
    role: 'core', ageTracks: ['6-9岁', '9-12岁'],
    mediaIds: ['54725953', '74436532', '74436530', '74436527', '74436483'], sortOrder: 3,
  },
  {
    slug: 'roald-dahl', sectionSlug: 'chapters', datasetView: 'curated',
    title: '罗尔德·达尔经典', subtitle: '查理和巧克力工厂/玛蒂尔达/好心眼儿巨人等 19 册',
    role: 'core', ageTracks: ['6-9岁', '9-12岁'],
    mediaIds: [
      '60000592', '54683203', '60000601', '54683926', '54683198', '54680586', '54683218',
      '54684594', '101590058', '54680590', '54680566', '54680606', '54680621', '54680561',
      '60000595', '60000593', '60000594', '54682286', '54727020',
    ], sortOrder: 4,
  },
  {
    slug: 'wimpy-kid', sectionSlug: 'chapters', datasetView: 'curated',
    title: '小屁孩日记 1–14', subtitle: 'Diary of a Wimpy Kid #1–#14 原版校园经典全收',
    role: 'core', ageTracks: ['9-12岁'],
    mediaIds: [
      '54731271', '54680618', '54680812', '54680770', '54680674', '54680658', '54680594',
      '54680568', '54677917', '54677902', '54677890', '54677864', '54677856', '54677853',
    ], sortOrder: 5,
  },
  {
    slug: 'charlottes-web', sectionSlug: 'chapters', datasetView: 'curated',
    title: '夏洛的网 & 讲读', subtitle: '纽伯瑞经典名著正文 + 讲读手册 1–2',
    role: 'optional', ageTracks: ['9-12岁'],
    mediaIds: ['54732295', '54727337', '54727329'], sortOrder: 6,
  },
  {
    slug: 'science-magazines', sectionSlug: 'chapters', datasetView: 'curated',
    title: '科普进阶与原版期刊', subtitle: 'Let\'s Read and Find Out 1–2 + Click + TIME for Kids',
    role: 'core', ageTracks: ['6-9岁', '9-12岁'],
    mediaIds: [
      '54726897', '54725738',
      '54678131', '54678130', '54678129', '54678132',
      '54678161', '54678160', '54678159', '54678158', '54678157',
    ], sortOrder: 7,
  },
];

export function mergeAllCollections(base: CollectionDef[]): CollectionDef[] {
  const patches = [...CURATED_MERGE_PATCHES, ...CURATED_EXTRA_MERGE_PATCHES];
  const patchMap = new Map(patches.map((p) => [p.slug, p]));
  const merged = base.map((c) => {
    const p = patchMap.get(c.slug);
    if (!p) return c;
    return {
      ...c,
      title: p.title ?? c.title,
      subtitle: p.subtitle ?? c.subtitle,
      ageTracks: p.ageTracks ?? c.ageTracks,
      mediaIds: [...(p.prependMediaIds || []), ...c.mediaIds, ...(p.appendMediaIds || [])],
    };
  });
  return [...merged, ...CURATED_NEW_COLLECTIONS, ...CHAPTER_COLLECTIONS];
}
