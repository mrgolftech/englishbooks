export interface SectionDef {
  slug: string;
  title: string;
  subtitle: string;
  loopTag: 'listen' | 'watch' | 'read' | 'phonics' | 'speak' | 'course';
  sortOrder: number;
}

export interface CollectionDef {
  slug: string;
  sectionSlug: string;
  datasetView: 'preschool' | 'curated';
  title: string;
  subtitle: string;
  role: 'core' | 'optional';
  ageTracks: string[];
  stepLabel?: string;
  mediaIds: string[];
  sortOrder: number;
}

export const COURSE_SECTIONS: SectionDef[] = [
  { slug: 'songs', title: '儿歌磨耳朵', subtitle: '节奏韵文与连播熏听，零压力浸泡语感', loopTag: 'listen', sortOrder: 1 },
  { slug: 'animations', title: '启蒙动画', subtitle: '低幼高频情境剧集，看动画转绘本点读', loopTag: 'watch', sortOrder: 2 },
  { slug: 'readers', title: '分级绘本', subtitle: '开口主线、分级故事、实景科普与大班过渡', loopTag: 'read', sortOrder: 3 },
  { slug: 'phonics', title: '自然拼读', subtitle: '四步解码链与高频词，实现见词能读', loopTag: 'phonics', sortOrder: 4 },
  { slug: 'dubbing', title: '趣味配音', subtitle: '原声示范与去人声伴奏，亲子开口跟读输出', loopTag: 'speak', sortOrder: 5 },
  { slug: 'textbooks', title: '原版主课', subtitle: '幼小至小学体系教材，单元制听说读写综合推进', loopTag: 'course', sortOrder: 6 },
  { slug: 'chapters', title: '桥梁初章', subtitle: '桥梁书、现象级初章、经典文学与原版科普期刊', loopTag: 'read', sortOrder: 7 },
];

export const PRESCHOOL_COLLECTIONS: CollectionDef[] = [
  // 1. 儿歌磨耳朵 (9 本)
  {
    slug: 'sss', sectionSlug: 'songs', datasetView: 'preschool',
    title: 'Super Simple Songs', subtitle: '全球启蒙儿歌天花板，270 首带字幕视听连播',
    role: 'core', ageTracks: ['3-4岁', '4-5岁'], mediaIds: ['58536086'], sortOrder: 1,
  },
  {
    slug: 'pinkfong', sectionSlug: 'songs', datasetView: 'preschool',
    title: '碰碰狐 Pinkfong 主题包', subtitle: '字母、拼读、好习惯、形状与恐龙 5 大热门主题',
    role: 'optional', ageTracks: ['3-4岁', '4-5岁'],
    mediaIds: ['54682459', '89495443', '89495439', '89495440', '89495442'], sortOrder: 2,
  },
  {
    slug: 'sing-along', sectionSlug: 'songs', datasetView: 'preschool',
    title: 'Sing Along 彩虹兔 1–2 辑', subtitle: '廖彩杏核心韵文儿歌，支持视频与绘本点读',
    role: 'core', ageTracks: ['3-4岁', '4-5岁'], mediaIds: ['54722376', '54722374'], sortOrder: 3,
  },
  {
    slug: 'childs-play', sectionSlug: 'songs', datasetView: 'preschool',
    title: "Child's Play 洞洞韵文", subtitle: '经典磨耳朵韵文绘本，19 首高频童谣',
    role: 'core', ageTracks: ['3-4岁', '4-5岁'], mediaIds: ['54727529'], sortOrder: 4,
  },
  // 2. 启蒙动画 (10 本)
  {
    slug: 'peppa-pig', sectionSlug: 'animations', datasetView: 'preschool',
    title: 'Peppa Pig 小猪佩奇 S1–S4', subtitle: '音图视全能季，看完动画直接点读巩固与学词',
    role: 'core', ageTracks: ['4-5岁', '5-6岁'],
    mediaIds: ['54727489', '54727471', '54727658', '54727640'], sortOrder: 1,
  },
  {
    slug: 'yakka-dee-anim', sectionSlug: 'animations', datasetView: 'preschool',
    title: 'Yakka Dee 亚克迪动画 S1–S3', subtitle: 'BBC 开口神作，每集高频复现一个核心词',
    role: 'core', ageTracks: ['3-4岁', '4-5岁'],
    mediaIds: ['54683908', '54683901', '54683903'], sortOrder: 2,
  },
  {
    slug: 'maisy', sectionSlug: 'animations', datasetView: 'preschool',
    title: '小鼠波波 Maisy', subtitle: '106 集慢速生活情景动画与绘本，温和不刺眼',
    role: 'core', ageTracks: ['3-4岁', '4-5岁'], mediaIds: ['54681902'], sortOrder: 3,
  },
  {
    slug: 'penelope', sectionSlug: 'animations', datasetView: 'preschool',
    title: '蓝色小考拉 Penelope', subtitle: '54 集英音生活短剧，带点读与词汇解析',
    role: 'core', ageTracks: ['3-4岁', '4-5岁'], mediaIds: ['54727422'], sortOrder: 4,
  },
  {
    slug: 'little-fox-1', sectionSlug: 'animations', datasetView: 'preschool',
    title: 'Little Fox 1 连载动画绘本', subtitle: '12 套 502 集全能大库，含 The Big Green Forest 精讲联动',
    role: 'core', ageTracks: ['4-5岁', '5-6岁'], mediaIds: ['54683160'], sortOrder: 5,
  },
  // 3. 分级绘本 (44 本)
  {
    slug: 'heinemann', sectionSlug: 'readers', datasetView: 'preschool',
    title: '海尼曼 Heinemann GK–G1', subtitle: '零基础开口神器，句型滚雪球复现，全套点读+测验',
    role: 'core', ageTracks: ['3-4岁', '4-5岁', '5-6岁'],
    mediaIds: ['54684325', '54732254'], sortOrder: 1,
  },
  {
    slug: 'raz', sectionSlug: 'readers', datasetView: 'preschool',
    title: 'RAZ 分级阅读 aa–E', subtitle: '学龄前 6 级 595 本全覆盖，科普与故事均衡拉通',
    role: 'core', ageTracks: ['3-4岁', '4-5岁', '5-6岁'],
    mediaIds: ['58535647', '58535638', '58535646', '58535652', '58535653', '58535660'], sortOrder: 2,
  },
  {
    slug: 'oxford-tree', sectionSlug: 'readers', datasetView: 'preschool',
    title: '牛津阅读树蓝标 1–3 级', subtitle: 'Biff & Chip 趣味故事主线，含 DD 拓展共 9 册',
    role: 'core', ageTracks: ['4-5岁', '5-6岁'],
    mediaIds: ['54727772', '54727810', '54727809', '54727823', '54727817', '54727777', '54727790', '54727793', '54727788'], sortOrder: 3,
  },
  {
    slug: 'red-rocket', sectionSlug: 'readers', datasetView: 'preschool',
    title: '红火箭 Foundation–Early 1', subtitle: '故事与非虚构配对平滑过渡，共 7 级 175 课',
    role: 'optional', ageTracks: ['3-4岁', '4-5岁', '5-6岁'],
    mediaIds: ['54726034', '54725876', '54725952', '54725676', '54725607', '54725268', '54725358'], sortOrder: 4,
  },
  {
    slug: 'first-little-readers', sectionSlug: 'readers', datasetView: 'preschool',
    title: '学乐小薄本 A–D', subtitle: '每页一句话、画风可爱，极适合低龄自主指读建立信心',
    role: 'core', ageTracks: ['3-4岁', '4-5岁'],
    mediaIds: ['54726738', '54726452', '54726061', '54725951'], sortOrder: 5,
  },
  {
    slug: 'classic-booklists', sectionSlug: 'readers', datasetView: 'preschool',
    title: '廖彩杏 & 吴敏兰经典书单', subtitle: '前 23 周经典韵文绘本 + 吴敏兰精选 25 本大师绘本',
    role: 'core', ageTracks: ['3-4岁', '4-5岁'],
    mediaIds: ['54730638', '54730616', '54730606', '54730663', '54758088'], sortOrder: 6,
  },
  {
    slug: 'preschool-science', sectionSlug: 'readers', datasetView: 'preschool',
    title: '低龄实景科普绘本', subtitle: '学乐 Guided Science A–D + 国家地理儿童百科入门级',
    role: 'core', ageTracks: ['4-5岁', '5-6岁'],
    mediaIds: ['54726918', '54726879', '54727064', '54726825', '54731182'], sortOrder: 7,
  },
  {
    slug: 'bridge-readers', sectionSlug: 'readers', datasetView: 'preschool',
    title: '大班自主阅读过渡包', subtitle: 'I Can Read（饼干狗/皮特猫/小毛孩）+ 兰登 1 + 小猪小象',
    role: 'core', ageTracks: ['5-6岁'],
    mediaIds: ['54732203', '54728186', '54732804', '54732705', '54729814', '54729325'], sortOrder: 8,
  },
  // 4. 自然拼读 (37 本)
  {
    slug: 'phonics-anim', sectionSlug: 'phonics', datasetView: 'preschool',
    title: '字母积木 & 跳跳蛙全集', subtitle: 'BBC Alphablocks S1–S4 + LeapFrog 拼读启蒙动画',
    role: 'core', ageTracks: ['4-5岁', '5-6岁'], stepLabel: 'Step 1 动画启蒙',
    mediaIds: ['54731984', '54731989', '54732005', '54731983', '54727770'], sortOrder: 1,
  },
  {
    slug: 'oxford-phonics', sectionSlug: 'phonics', datasetView: 'preschool',
    title: '牛津自然拼读 L1–L5', subtitle: 'Oxford Phonics World 主课 5 级 + 配套绘本，含测验',
    role: 'core', ageTracks: ['4-5岁', '5-6岁'], stepLabel: 'Step 2 拼读主课',
    mediaIds: ['54722214', '54722173', '54722178', '54722172', '54722170', '54683316', '54727487'], sortOrder: 2,
  },
  {
    slug: 'phonics-kids', sectionSlug: 'phonics', datasetView: 'preschool',
    title: '蒲公英唱跳拼读 1A–3B', subtitle: 'Phonics Kids 低龄唱跳韵律版，适合 3–5 岁轻松入门',
    role: 'optional', ageTracks: ['3-4岁', '4-5岁'], stepLabel: 'Step 2 低龄选配',
    mediaIds: ['54732234', '54731968', '54732630', '54732584', '54732439', '54732367'], sortOrder: 3,
  },
  {
    slug: 'decodable-readers', sectionSlug: 'phonics', datasetView: 'preschool',
    title: '解码巩固三件套', subtitle: 'ORT Phonics 1–4 + 学乐解码 A–D + 丽声自然拼读 1–3',
    role: 'core', ageTracks: ['5-6岁'], stepLabel: 'Step 3 解码实战',
    mediaIds: ['54724378', '54724379', '54723787', '54723782', '54729917', '54729754', '54729548', '54729223', '54727876', '54727952', '54727982'], sortOrder: 4,
  },
  {
    slug: 'sight-words', sectionSlug: 'phonics', datasetView: 'preschool',
    title: '高频词双组合', subtitle: 'Sight Word Kids 1A–3B + Nonfiction Sight Word A–B',
    role: 'core', ageTracks: ['4-5岁', '5-6岁'], stepLabel: 'Step 4 高频词',
    mediaIds: ['54732169', '54733103', '54733100', '54733098', '54733093', '54733085', '54726657', '54725604'], sortOrder: 5,
  },
  // 5. 趣味配音 (23 本)
  {
    slug: 'yakka-dee-dub', sectionSlug: 'dubbing', datasetView: 'preschool',
    title: 'Yakka Dee 开口配音 1–3', subtitle: '短句高频模仿，附去人声伴奏与逐句配音轴',
    role: 'core', ageTracks: ['3-4岁', '4-5岁'],
    mediaIds: ['63317733', '63317732', '63317731'], sortOrder: 1,
  },
  {
    slug: 'bluey-dub', sectionSlug: 'dubbing', datasetView: 'preschool',
    title: '布鲁伊 Bluey 亲子配音', subtitle: '高分日常亲子对话精选 4 辑，原汁原味生活口语',
    role: 'core', ageTracks: ['4-5岁', '5-6岁'],
    mediaIds: ['54680946', '54680940', '54680891', '54680944'], sortOrder: 2,
  },
  {
    slug: 'vooks-dub', sectionSlug: 'dubbing', datasetView: 'preschool',
    title: 'Vooks 动态绘本配音', subtitle: '10 辑慢语速动态有声绘本，101 个分幕跟读片段',
    role: 'core', ageTracks: ['4-5岁', '5-6岁'],
    mediaIds: ['58282194', '58282195', '58282196', '58282193', '58282198', '58282184', '58282186', '58282187', '58282190', '58282191'], sortOrder: 3,
  },
  {
    slug: 'english-sing-sing-dub', sectionSlug: 'dubbing', datasetView: 'preschool',
    title: 'English Sing Sing 情景配音', subtitle: '6 辑日常高频对话情景短剧，适合角色扮演配音',
    role: 'core', ageTracks: ['4-5岁', '5-6岁'],
    mediaIds: ['63317719', '63317721', '63317720', '63317723', '63317722', '63317725'], sortOrder: 4,
  },
  // 6. 原版主课 (6 本)
  {
    slug: 'super-safari', sectionSlug: 'textbooks', datasetView: 'preschool',
    title: '剑桥 Super Safari 1–3', subtitle: '剑桥原版幼儿主教材，故事与歌谣并重',
    role: 'optional', ageTracks: ['4-5岁', '5-6岁'],
    mediaIds: ['54723870', '54731364', '54723911'], sortOrder: 1,
  },
  {
    slug: 'show-and-tell', sectionSlug: 'textbooks', datasetView: 'preschool',
    title: '牛津 Show and Tell 1–3 二版', subtitle: '牛津探究式幼儿主课，与小学阶段自然衔接',
    role: 'optional', ageTracks: ['4-5岁', '5-6岁'],
    mediaIds: ['54723346', '54723490', '54723410'], sortOrder: 2,
  },
];
