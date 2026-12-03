# usage: q.py course cmd args ; cmds: untaught LID "text" ; first word ; with "phrase" ; own ID
import sys; sys.path.insert(0,__import__('os').path.dirname(__file__)); from lib import C
c=C(sys.argv[1]); cmd=sys.argv[2]
if cmd=='untaught': print(c.untaught(sys.argv[3],sys.argv[4]), 'known:',c.untaught(sys.argv[3],sys.argv[5],'known') if len(sys.argv)>5 else '')
elif cmd=='first':
    for w in sys.argv[3:]: print(w,'->',c.first(w))
elif cmd=='with': r=c.rows_with(sys.argv[3]); print(len(r),r[:15])
elif cmd=='own':
    for i in sys.argv[3:]: print(i,c.own.get(i))
