import { Text, View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './theme';
import type { IconName } from './ui';

export function Masthead({label, title, detail, icon, badge}: {label:string; title:string; detail?:string; icon: IconName; badge?:string}) {
  return <View style={s.hero}>
    <View style={s.row}><View style={s.emblem}><Ionicons name={icon} size={23} color={colors.accent}/></View>
      {badge ? <Text style={s.badge}>{badge}</Text> : null}
    </View>
    <Text style={s.eyebrow}>{label}</Text>
    <Text accessibilityRole="header" style={s.title}>{title}</Text>
    {detail ? <Text style={s.detail}>{detail}</Text> : null}
  </View>;
}

export const s = StyleSheet.create({
  hero:{backgroundColor:colors.navy,borderRadius:22,padding:20,gap:5},
  row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'},
  emblem:{width:42,height:42,alignItems:'center',justifyContent:'center',borderRadius:13,backgroundColor:colors.navySoft},
  eyebrow:{color:colors.accent,fontWeight:'700',letterSpacing:1.6,fontSize:11,textTransform:'uppercase',marginTop:10},
  title:{color:colors.paper,fontSize:28,fontWeight:'700',letterSpacing:-0.6},
  detail:{color:'#D0DFDE',fontSize:14,lineHeight:21},
  badge:{color:colors.cream,fontSize:12,fontWeight:'700',backgroundColor:colors.navySoft,borderRadius:14,paddingHorizontal:12,paddingVertical:6},
  label:{fontSize:14,fontWeight:'700',color:colors.ink},
  body:{fontSize:14,lineHeight:21,color:colors.muted},
  name:{color:colors.ink,fontSize:18,fontWeight:'700'},
});
