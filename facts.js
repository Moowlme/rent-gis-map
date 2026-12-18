// One advertised whole-unit listing per location. Keep the source and unit size together.
const samples={
 '山河锦旭府':[3000,'西区 · 1室 50㎡','4845802329841672',2025,'https://hz.5i5j.com/xq_news/100000002128752.html'],
 '中南白马湖壹号':[3880,'2室 67.73㎡','4883089577765890',2017,'https://mfang.58.com/hz/xinfang/xq100469762/xiangqing/'],
 '陈湘华庭东区':[3300,'陈湘华庭 · 分区待核 · 2室 70㎡','4883891422997514',2024,'https://mfang.58.com/hz/xinfang/xq103424012/'],
 '和雅闻兴府':[3500,'1室 70㎡','4877169630766090',2024,'https://hangzhou.anjuke.com/sale/xiaoshan-q-wenyan/y1/'],
 '戈雅公寓':[null,null,null,2006,'https://www.jia.com/zxq/hangzhou/lp-87669/xqcs/'],
 '隐龙湾':[2000,'商住楼 · 1室 55.57㎡','4868293687503872',2009,'https://hz.5i5j.com/sold/913410313.html'],
 '冠山小区':[3500,'2室 58㎡','4878954368279554',2011,'https://hz.58.com/xinfang/xq100460270-fangjia.html'],
 '长虹南苑':[2100,'1室 50㎡','4879660722351108'],
 '杨家墩悦府':[2100,'1室 50㎡','4854209967270914',2010,'https://mfang.58.com/hz/xinfang/xq103674164/fangjia/'],
 '中兴和园':[2800,'1室 54.73㎡','4868408040188938',2010,'https://mfang.58.com/hz/xinfang/xq100469876/'],
 '湘湖人家西区':[null,null,null,2008,'https://mfang.58.com/hz/xinfang/xq100465569/xiangqing/'],
 '三江新村':[null,null,null,2000,'https://hz.5i5j.com/sold/913483806.html'],
 '白马湖小区鸿雁苑':[null,null,null,2008,'https://hz.esf.fang.com/loupan/2010183628.htm'],
 '湘湖9号':[2400,'2室 48.40㎡','4780579528744968',2014,'https://hz.5i5j.com/sold/91104374.html'],
 '三江阳光银座':[2400,'时代湘湖 · 2室 36.23㎡','4867568086540302',2020,'https://hangzhou.anjuke.com/prop/view/S3515422215806977'],
 '湘湖人家东区':[null,null,null,2008,'https://hz.58.com/xq/wenyan/'],
 '叠潮雅庭':[null,null,null,2025,'https://hangzhou.anjuke.com/sale/xiaoshan-q-wenyan/y1/']
}
function classify(n){
 if(/自行车租赁点|公交站|停车场|充电站|售楼处|物业服务中心/.test(n))return '非住宅设施'
 if(n==='长兴苑小区-南区')return '与主小区重叠'
 if(/过渡房|老年安置|敬老院|养老院|学生公寓|员工公寓|宿舍|学校|学院|[东西南北]门$/.test(n))return '专用住宅'
 if(/公租房|保障房|蓝领公寓|人才公寓|廉租房|保障性/.test(n))return '资格限制'
 if(/社区$|^(湘湖金融镇|风情园|青山头|环亚航|水城|南岸|老虎洞村|陈家村|立志园|立业园)$/.test(n))return '待核实'
 return /公寓|美寓|三江阳光银座|中南白马湖壹号|中兴和园|隐龙湾|湘湖人家西区/.test(n)?'公寓':'住宅'
}

