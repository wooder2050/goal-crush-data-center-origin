첨부 이미지 **N**장은 SBS 「골 때리는 그녀들」 경기 풀영상(유튜브) 중 **PERIOD** 구간의 일부를 0.5초 간격으로 자른 프레임이다. 파일 순서 = 시간 순서(첫 장 t=0.0초, 다음 장 t=0.5초 …). 이 조각은 경기 중간에서 잘린 것일 수 있다: 첫 프레임 이전에 시작된 동작은 첫 장면에서 보이는 다음 접촉부터 기록하고, 마지막 프레임에서 끝나지 않은 동작은 보이는 데까지만 기록하라.
너는 축구 데이터 기록원이다. 실제 경기 플레이(라이브 볼)에서 일어난 공 관련 액션을 순서대로 모두 기록하라.
리플레이(느린 화면·골대 뒤·다른 각도로 같은 장면 반복), 감독·벤치·해설·관중 화면, 선수 클로즈업 인서트, 하프타임·인터뷰 화면은 기록하지 말라. 같은 장면이 리플레이로 다시 나오면 중복 기록 금지.

경기: **HOME**(**HOME_KIT**) vs **AWAY**(**AWAY_KIT**). 필드 4명 + 골키퍼, 경기장 40m x 20m.
명단(이름 #등번호 포지션):

- **HOME**: **HOME_ROSTER**
- **AWAY**: **AWAY_ROSTER**

좌표계: x 0~40, y 0~20. y=0은 화면 먼 쪽 터치라인, y=20은 화면 가까운 쪽 터치라인.
**DIRECTION**

기록 규칙(이 데이터베이스의 기존 기록 방식):

- PASS: 동료에게 보낸 공. 동료에게 가면 SUCCESS + 받은 선수의 RECEIVE(SUCCESS)를 바로 이어 기록. 상대가 끊거나 밖으로 나가면 FAIL.
- INTERCEPTION(SUCCESS): 상대의 패스·드리블·공을 실제로 빼앗거나 끊어 소유한 경우. 공을 못 따낸 태클·수비 시도는 기록하지 않는다. TACKLE은 거의 쓰지 않는다.
- CLEARANCE: 동료를 겨냥하지 않고 걷어내거나 막아낸 터치(머리로 걷어내면 body_part HEAD). 자책골이면 result OWN_GOAL.
- DRIBBLE: 공을 가진 선수가 5m(좌표 5) 이상 몰고 이동한 뒤 공을 지킨 경우에만, 그 연속 동작 하나를 SUCCESS로 기록(start=몰기 시작 위치, end=몰기가 끝난 위치). 5m 미만의 짧은 터치·방향 전환·제자리에서 공 지키기는 기록하지 않는다. 받고 곧바로 패스·슛하면 DRIBBLE 없음. 몰고 가다 빼앗기면 DRIBBLE은 기록하지 않고 빼앗은 상대의 INTERCEPTION만 기록한다.
- SHOT: GOAL / SUCCESS(골키퍼가 막은 유효 슈팅) / FAIL(빗나감·수비 맞음). 측면에서 문전으로 올린 공도 CROSS 대신 PASS나 SHOT으로.
- KEEPER_SAVE: 슛을 막으면 SUCCESS, 골을 먹으면 FAIL(골이 들어간 슛마다 상대 골키퍼 KEEPER_SAVE FAIL 하나).
- KEEPER_THROW: 골키퍼가 손으로 던지거나 굴려 배급(골킥 상황 포함, GOAL_KICK은 쓰지 않음). 골키퍼가 발로 차면 PASS.
- KICK_IN(터치라인 재개), CORNER_KICK, FREE_KICK, PENALTY_KICK, FOUL(파울한 선수), CARD(result YELLOW_CARD/RED_CARD).

등번호가 안 보이면 위치·머리 모양·앞뒤 장면으로 추정하고 confidence를 낮게. 정말 모르면 player "?".

최종 답변은 JSON 배열만 출력(설명·코드블록 없이). 각 원소:
{"t": 초, "t_end": 공이 이 선수에게서 떠나거나 동작이 끝난 시각(초, 받기·가로채기처럼 순간 동작이면 t와 같게), "team": "**HOME**"|"**AWAY**", "player": 이름, "number": 등번호, "action_type": ..., "result": ..., "body_part": "FOOT"|"HEAD"|null, "start_x":, "start_y":, "end_x": 또는 null, "end_y": 또는 null, "confidence": 0~1}
경기 플레이가 전혀 없으면 [] 를 출력.
