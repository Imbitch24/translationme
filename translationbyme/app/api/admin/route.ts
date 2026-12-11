import { NextResponse } from 'next/server';
import { getAdminSupabase } from '@/lib/supabase';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { action, adminId } = body;
    const supabaseAdmin = getAdminSupabase();

    const { data: adminCheck } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', adminId)
      .single();

    if (adminCheck?.role !== 'admin') {
      return NextResponse.json({ error: 'Admin ခွင့်ပြုချက် မရှိပါ' }, { status: 403 });
    }

    if (action === 'generate_account') {
      const { email, displayName } = body;
      const generatedPassword = `Nov@${Math.random().toString(36).slice(-6)}#${Math.floor(10 + Math.random() * 89)}`;

      const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
        email,
        password: generatedPassword,
        email_confirm: true,
      });

      if (authErr) return NextResponse.json({ error: authErr.message }, { status: 400 });

      await supabaseAdmin.from('profiles').insert({
        id: authData.user.id,
        email,
        display_name: displayName || email.split('@')[0],
        role: 'customer',
        status: 'approved',
        novel_quota: 5,
      });

      return NextResponse.json({ success: true, email, password: generatedPassword });
    }

    if (action === 'update_user_status') {
      const { targetUserId, status } = body;
      await supabaseAdmin.from('profiles').update({ status }).eq('id', targetUserId);
      return NextResponse.json({ success: true });
    }

    if (action === 'add_quota_5') {
      const { targetUserId } = body;
      const { data: user } = await supabaseAdmin
        .from('profiles')
        .select('novel_quota')
        .eq('id', targetUserId)
        .single();

      const newQuota = (user?.novel_quota || 5) + 5;
      await supabaseAdmin.from('profiles').update({ novel_quota: newQuota }).eq('id', targetUserId);
      return NextResponse.json({ success: true, newQuota });
    }

    if (action === 'toggle_novel_visibility') {
      const { novelId, forceHidden } = body;
      await supabaseAdmin
        .from('novels')
        .update({ admin_force_hidden: forceHidden })
        .eq('id', novelId);
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
