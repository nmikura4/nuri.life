import { useState, useEffect, useRef } from 'react';
import { collection, doc, setDoc, deleteDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../../../firebase';
import { useConfirm } from '../../../hooks/useConfirm';
import { useAlert } from '../../../hooks/useAlert';
import { tr } from '../../../i18n';

/**
 * Категории финансов (`users/{uid}/categories`) и всё состояние их редактора: новая категория,
 * правка категории и подкатегории, раскрытые категории, перетаскивание для порядка.
 * Состояние общее для всех строк: пока правится одна категория, подкатегории скрыты у всех.
 */
export function useCategoryEditor(user) {
  const confirm = useConfirm();
  const showAlert = useAlert();
  // Ошибка записи видна, введённое не теряется (N53); пишутся только изменённые поля, не категория целиком
  const report = (what, e) => { console.error(what, e); showAlert(what + ': ' + e.message); };
  const [categories, setCategories] = useState([]);
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState('expense');
  const [newCatIcon, setNewCatIcon] = useState('Tag');
  const [newCatBudget, setNewCatBudget] = useState('');
  
  const [editingCatId, setEditingCatId] = useState(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatIcon, setEditCatIcon] = useState('Tag');
  const [editCatBudget, setEditCatBudget] = useState('');

  const [expandedCats, setExpandedCats] = useState({});

  // Subcategory states
  const [newSubcatName, setNewSubcatName] = useState({});
  const [newSubcatIcon, setNewSubcatIcon] = useState({});
  const [editingSubcatId, setEditingSubcatId] = useState(null);
  const [editSubcatName, setEditSubcatName] = useState('');
  const [editSubcatIcon, setEditSubcatIcon] = useState('Tag');

  // Drag and drop refs
  const dragCatId = useRef(null);
  const draggedOverCatId = useRef(null);
  const dragSubcatId = useRef(null);
  const draggedOverSubcatId = useRef(null);

  // Styling state for drag feedback
  const [draggingCatId, setDraggingCatId] = useState(null);
  const [dragOverCatTargetId, setDragOverCatTargetId] = useState(null);
  const [draggingSubcatId, setDraggingSubcatId] = useState(null);
  const [dragOverSubcatTargetId, setDragOverSubcatTargetId] = useState(null);

  useEffect(() => {
    if (!user) return;
    const unsubCat = onSnapshot(collection(db, "users", user.uid, "categories"), (snapshot) => {
      setCategories(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    });
    return () => unsubCat();
  }, [user]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const id = crypto.randomUUID();
    const typeCats = categories.filter(c => c.type === newCatType);
    try {
      await setDoc(doc(db, "users", user.uid, "categories", id), {
        id,
        name: newCatName.trim(),
        type: newCatType,
        iconName: newCatIcon,
        budget: newCatType === 'expense' && newCatBudget ? Number(newCatBudget) : null,
        subcategories: [],
        order: typeCats.length
      });
    } catch (err) {
      report(tr('The category was not added'), err);
      return;
    }
    setNewCatName('');
    setNewCatBudget('');
  };

  const startEdit = (cat) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
    setEditCatIcon(cat.iconName || 'Tag');
    setEditCatBudget(cat.budget ? String(cat.budget) : '');
  };

  const saveEdit = async (cat) => {
    if (editCatName.trim()) {
      try {
        await setDoc(doc(db, "users", user.uid, "categories", cat.id), {
          name: editCatName.trim(),
          iconName: editCatIcon,
          budget: cat.type === 'expense' && editCatBudget ? Number(editCatBudget) : null
        }, { merge: true });
      } catch (err) {
        report(tr('The category was not saved'), err);
        return; // правка остаётся открытой
      }
    }
    setEditingCatId(null);
  };

  const handleDelete = async (id) => {
    if (await confirm(tr('Delete this category? All its subcategories will be deleted as well.'))) {
      try {
        await deleteDoc(doc(db, "users", user.uid, "categories", id));
      } catch (err) {
        report(tr('The category was not deleted'), err);
      }
    }
  };

  const handleAddSubcat = async (e, cat) => {
    e.preventDefault();
    const subName = newSubcatName[cat.id];
    if (!subName || !subName.trim()) return;
    
    const newSub = {
      id: crypto.randomUUID(),
      name: subName.trim(),
      iconName: newSubcatIcon[cat.id] || 'Tag',
      order: (cat.subcategories || []).length
    };
    
    try {
      await setDoc(doc(db, "users", user.uid, "categories", cat.id), {
        subcategories: [...(cat.subcategories || []), newSub]
      }, { merge: true });
    } catch (err) {
      report(tr('The subcategory was not added'), err);
      return;
    }
    
    setNewSubcatName(prev => ({ ...prev, [cat.id]: '' }));
  };

  const startEditSubcat = (subcat) => {
    setEditingSubcatId(subcat.id);
    setEditSubcatName(subcat.name);
    setEditSubcatIcon(subcat.iconName || 'Tag');
  };

  const saveEditSubcat = async (cat, subcatId) => {
    if (editSubcatName.trim()) {
      const updatedSubcategories = (cat.subcategories || []).map(sub => 
        sub.id === subcatId ? { ...sub, name: editSubcatName.trim(), iconName: editSubcatIcon } : sub
      );
      try {
        await setDoc(doc(db, "users", user.uid, "categories", cat.id), { subcategories: updatedSubcategories }, { merge: true });
      } catch (err) {
        report(tr('The subcategory was not saved'), err);
        return; // правка остаётся открытой
      }
    }
    setEditingSubcatId(null);
  };

  const handleDeleteSubcat = async (cat, subcatId) => {
    if (await confirm(tr('Delete this subcategory?'))) {
      const updatedSubcategories = (cat.subcategories || []).filter(sub => sub.id !== subcatId);
      try {
        await setDoc(doc(db, "users", user.uid, "categories", cat.id), { subcategories: updatedSubcategories }, { merge: true });
      } catch (err) {
        report(tr('The subcategory was not deleted'), err);
      }
    }
  };

  const toggleCatExpand = (catId) => setExpandedCats(p => ({ ...p, [catId]: !p[catId] }));

  const handleCatDrop = async (e, typeList) => {
    e.preventDefault();
    setDraggingCatId(null);
    setDragOverCatTargetId(null);
    
    if (!dragCatId.current || !draggedOverCatId.current) return;
    if (dragCatId.current === draggedOverCatId.current) return;

    const items = [...typeList];
    const dragIdx = items.findIndex(c => c.id === dragCatId.current);
    const dropIdx = items.findIndex(c => c.id === draggedOverCatId.current);

    if (dragIdx === -1 || dropIdx === -1) return;

    const [draggedItem] = items.splice(dragIdx, 1);
    items.splice(dropIdx, 0, draggedItem);

    // Update order optimistically; при ошибке записи порядок возвращается
    const before = categories;
    setCategories(prev => {
      const otherCats = prev.filter(c => c.type !== draggedItem.type);
      const updatedTypeCats = items.map((cat, idx) => ({ ...cat, order: idx }));
      return [...otherCats, ...updatedTypeCats];
    });

    const batchUpdates = items.map((cat, idx) => {
      return setDoc(doc(db, "users", user.uid, "categories", cat.id), { order: idx }, { merge: true });
    });
    try {
      await Promise.all(batchUpdates);
    } catch (err) {
      setCategories(before);
      report(tr('The new order was not saved'), err);
    }
    
    dragCatId.current = null;
    draggedOverCatId.current = null;
  };

  const handleSubcatDrop = async (e, cat) => {
    e.stopPropagation();
    e.preventDefault();
    setDraggingSubcatId(null);
    setDragOverSubcatTargetId(null);

    if (!dragSubcatId.current || !draggedOverSubcatId.current) return;
    if (dragSubcatId.current === draggedOverSubcatId.current) return;

    const items = [...(cat.subcategories || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
    const dragIdx = items.findIndex(s => s.id === dragSubcatId.current);
    const dropIdx = items.findIndex(s => s.id === draggedOverSubcatId.current);

    if (dragIdx === -1 || dropIdx === -1) return;

    const [draggedItem] = items.splice(dragIdx, 1);
    items.splice(dropIdx, 0, draggedItem);

    const updatedSubcategories = items.map((sub, idx) => ({ ...sub, order: idx }));
    
    // Update locally first; при ошибке записи порядок возвращается
    const before = categories;
    setCategories(prev => prev.map(c => c.id === cat.id ? { ...c, subcategories: updatedSubcategories } : c));
    
    try {
      await setDoc(doc(db, "users", user.uid, "categories", cat.id), { subcategories: updatedSubcategories }, { merge: true });
    } catch (err) {
      setCategories(before);
      report(tr('The new order was not saved'), err);
    }

    dragSubcatId.current = null;
    draggedOverSubcatId.current = null;
  };

  // Обработчики перетаскивания строки категории
  const catDragProps = (cat, list) => ({
    draggable: true,
    onDragStart: (e) => {
      dragCatId.current = cat.id;
      setDraggingCatId(cat.id);
      e.dataTransfer.effectAllowed = 'move';
    },
    onDragEnter: (e) => {
      e.preventDefault();
      if (dragCatId.current && dragCatId.current !== cat.id) {
        draggedOverCatId.current = cat.id;
        setDragOverCatTargetId(cat.id);
      }
    },
    onDragOver: (e) => e.preventDefault(),
    onDragEnd: () => {
      setDraggingCatId(null);
      setDragOverCatTargetId(null);
    },
    onDrop: (e) => handleCatDrop(e, list),
  });

  // То же для подкатегории: события не всплывают до строки категории
  const subcatDragProps = (sub, cat) => ({
    draggable: true,
    onDragStart: (e) => {
      e.stopPropagation();
      dragSubcatId.current = sub.id;
      setDraggingSubcatId(sub.id);
      e.dataTransfer.effectAllowed = 'move';
    },
    onDragEnter: (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (dragSubcatId.current && dragSubcatId.current !== sub.id) {
        draggedOverSubcatId.current = sub.id;
        setDragOverSubcatTargetId(sub.id);
      }
    },
    onDragOver: (e) => { e.preventDefault(); e.stopPropagation(); },
    onDragEnd: (e) => {
      e.stopPropagation();
      setDraggingSubcatId(null);
      setDragOverSubcatTargetId(null);
    },
    onDrop: (e) => handleSubcatDrop(e, cat),
  });

  const incomes = categories.filter(c => c.type === 'income').sort((a, b) => (a.order || 0) - (b.order || 0));
  const expenses = categories.filter(c => c.type === 'expense').sort((a, b) => (a.order || 0) - (b.order || 0));

  return {
    incomes, expenses,
    newCatName, setNewCatName, newCatType, setNewCatType, newCatIcon, setNewCatIcon, newCatBudget, setNewCatBudget, handleAdd,
    editingCatId, setEditingCatId, editCatName, setEditCatName, editCatIcon, setEditCatIcon, editCatBudget, setEditCatBudget,
    startEdit, saveEdit, handleDelete,
    expandedCats, toggleCatExpand,
    newSubcatName, setNewSubcatName, newSubcatIcon, setNewSubcatIcon, handleAddSubcat,
    editingSubcatId, setEditingSubcatId, editSubcatName, setEditSubcatName, editSubcatIcon, setEditSubcatIcon,
    startEditSubcat, saveEditSubcat, handleDeleteSubcat,
    draggingCatId, dragOverCatTargetId, draggingSubcatId, dragOverSubcatTargetId,
    catDragProps, subcatDragProps,
  };
}
